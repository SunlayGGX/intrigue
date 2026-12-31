// The client side: keeps this computer's copy in step with the server, and works without it.
import fs from 'node:fs';
import https from 'node:https';
import type { IncomingMessage } from 'node:http';
import { buffer } from 'node:stream/consumers';
import type { Schema } from '@tiptap/pm/model';
import { WebSocket } from 'ws';
import * as Y from 'yjs';
import type { Asks, Duty } from '../core/assistant.ts';
import { mergeApart } from '../core/merge.ts';
import { pinned, type Address } from './cert.ts';
import { mediaIn, type Media } from './media.ts';
import { ACK, AI, AWARE, FILE, FULL, SAVE, UPDATE, VERSION, bytes, pack } from './wire.ts';

export type LinkState = 'none' | 'connecting' | 'online' | 'offline';
export interface LinkEvents { state(): void; aware(u: Uint8Array): void; file(f: string): void; conflicts(n: number): void }

export class Link {
  state: LinkState = 'none'; problem = ''; /** Files still to send or fetch. */ files = 0;
  /** What the server is known to have. Its difference with `doc` is the work done offline. */
  base: Y.Doc;
  /** When the server last had everything from here, and when it last wrote its database: by the clock of this computer. */
  syncedAt = 0; savedAt = 0; /** The models at work on the server. */ ai: Record<Duty, string> = { check: '', explain: '' }; private asked: ((bad?: string) => void)[] = [];
  private ws: WebSocket | null = null; private to: Address | null = null; private unsure: Uint8Array[] = []; private wait = 1e3;
  private timers: { retry?: NodeJS.Timeout; files?: NodeJS.Timeout; quiet?: NodeJS.Timeout } = {};
  private coming = new Map<string, Promise<void>>(); private busy = false; private again = false;
  doc: Y.Doc; private media: Media; private schema: Schema; private name: () => string; private on: LinkEvents;
  constructor(doc: Y.Doc, base: Y.Doc, media: Media, schema: Schema, name: () => string, on: LinkEvents) {
    this.doc = doc; this.base = base; this.media = media; this.schema = schema; this.name = name; this.on = on;
    doc.on('update', (u: Uint8Array, origin: unknown) => {
      if (this.state !== 'online') return;
      if (origin !== 'server') { this.unsure.push(u); this.ws!.send(pack(UPDATE, u)); }
      this.filesSoon();
    });
  }
  private set(state: LinkState, problem = '') { if (state === this.state && problem === this.problem) return; this.state = state; this.problem = problem; this.on.state(); }

  connect(to: Address) { this.close(); this.to = to; this.wait = 1e3; this.open(); }
  close() { this.to = null; clearTimeout(this.timers.retry); this.drop(); this.set('none'); }
  private drop() { const w = this.ws; this.ws = null; this.unsure = []; this.files = 0; this.ai = { check: '', explain: '' }; this.asked.splice(0).forEach((f) => f('The connection to the server was lost. Your work is safe on this computer.')); clearTimeout(this.timers.quiet); clearTimeout(this.timers.files); w?.removeAllListeners(); w?.on('error', () => {}); w?.terminate(); }
  private lost(why: string) {
    this.drop(); if (!this.to) return;
    this.set('offline', why);
    clearTimeout(this.timers.retry); this.timers.retry = setTimeout(() => this.open(), this.wait); this.wait = Math.min(this.wait * 1.7, 20e3);
  }
  /** Nothing is on its way. Said at most every five seconds, not at each letter. */
  private inStep() { if (this.state !== 'online' || this.unsure.length) return; const old = Date.now() - this.syncedAt > 5e3; this.syncedAt = Date.now(); if (old) this.on.state(); }
  /** Asks the server to write its database, with everything sent from here so far. */
  save(): Promise<void> {
    return new Promise((ok, fail) => {
      const late = setTimeout(() => done('The server did not confirm that it saved. It may run an older version of Intrigue.'), 10e3);
      const done = (bad?: string) => { clearTimeout(late); this.asked = this.asked.filter((f) => f !== done); if (bad) fail(new Error(bad)); else ok(); };
      this.asked.push(done); this.ws!.send(pack(SAVE));
    });
  }
  private open() {
    const to = this.to!;
    if (this.state !== 'offline') this.set('connecting');
    const ws = this.ws = new WebSocket(`wss://${to.host}:${to.port}/sync/${VERSION}`, { headers: { authorization: `Bearer ${to.key}` }, createConnection: pinned(to.pin) as never, maxPayload: 512e6, handshakeTimeout: 15e3, perMessageDeflate: false });
    let why = '';
    // The server says hello every 20 seconds; silence means that the network is gone.
    const heard = () => { clearTimeout(this.timers.quiet); this.timers.quiet = setTimeout(() => this.lost('The server stopped answering.'), 50e3); };
    ws.on('ping', () => { heard(); this.inStep(); });
    ws.on('unexpected-response', (_q, r) => { why = r.statusCode === 401 ? 'The server refused this invitation. Ask for a new one.' : r.statusCode === 426 ? 'The server runs another version of Intrigue. Update both.' : `The server answered ${r.statusCode}.`; this.lost(why); });
    ws.on('error', (e) => { why ||= explain(e, to.host); });
    ws.on('close', (code) => this.lost(why || (code === 4001 ? 'The invitation was replaced. Ask for a new one.' : 'The connection was lost.')));
    ws.on('message', (raw) => {
      heard();
      const m = bytes(raw), data = m.subarray(1);
      if (m[0] === FULL) this.meet(data);
      else if (m[0] === UPDATE) { Y.applyUpdate(this.base, data); Y.applyUpdate(this.doc, data, 'server'); }
      else if (m[0] === ACK) { const u = this.unsure.shift(); if (u) Y.applyUpdate(this.base, u); this.inStep(); }
      else if (m[0] === AWARE) this.on.aware(data);
      else if (m[0] === FILE) this.filesSoon();
      else if (m[0] === AI) { this.ai = JSON.parse(new TextDecoder().decode(data)); this.on.state(); }
      else if (m[0] === SAVE) { const x = JSON.parse(new TextDecoder().decode(data)) as { ago: number | null; yours?: boolean; bad?: string }; this.savedAt = x.ago === null ? 0 : Date.now() - x.ago; if (x.yours) this.asked[0]?.(x.bad && `The server could not save: ${x.bad}`); this.on.state(); }
    });
  }
  // shortcut: the server sends everything at each connection; send differences once stories weigh tens of megabytes
  private meet(state: Uint8Array) {
    const theirs = new Y.Doc(); Y.applyUpdate(theirs, state);
    const n = mergeApart(this.schema, this.base, this.doc, theirs, this.name());
    this.base = theirs; this.wait = 1e3;
    const ours = Y.encodeStateAsUpdate(this.doc, Y.encodeStateVector(theirs));
    this.unsure = [ours]; this.ws!.send(pack(UPDATE, ours));
    this.set('online'); if (n) this.on.conflicts(n);
    this.filesSoon();
  }
  sendAware(u: Uint8Array) { if (this.state === 'online') this.ws!.send(pack(AWARE, u)); }

  private request(method: string, path: string, headers: Record<string, string | number> = {}, body?: string | fs.ReadStream, signal?: AbortSignal): Promise<IncomingMessage> {
    const to = this.to; if (!to) return Promise.reject(new Error('Not connected'));
    return new Promise((ok, fail) => {
      const q = https.request({ host: to.host.replace(/^\[|\]$/g, ''), port: to.port, method, path, headers: { authorization: `Bearer ${to.key}`, ...headers }, signal, createConnection: pinned(to.pin) as never }, (r) => { if (r.statusCode! < 300) return ok(r); if (r.statusCode === 503) return void buffer(r).then((b) => fail(new Error(JSON.parse(b.toString()))), fail); r.resume(); fail(new Error(String(r.statusCode))); });
      q.on('error', fail);
      if (body instanceof fs.ReadStream) body.on('error', (e) => q.destroy(e)).pipe(q); else q.end(body);
    });
  }
  /** Asks the model of the server; the answer comes in pieces. */
  async *ask<K extends keyof Asks>(kind: K, ask: Asks[K], signal: AbortSignal): AsyncGenerator<string> {
    if (this.state !== 'online') throw new Error('The model is on the server, and the server is not connected.');
    const body = JSON.stringify(ask), r = await this.request('POST', `/ai/${kind}`, { 'content-type': 'application/json', 'content-length': Buffer.byteLength(body) }, body, signal); r.setEncoding('utf8');
    for await (const part of r) yield part as string;
  }
  /** Fetches a file from the server, once even if asked twice. */
  fetch(f: string): Promise<void> {
    if (this.media.has(f)) return Promise.resolve();
    let p = this.coming.get(f);
    if (!p) this.coming.set(f, p = this.request('GET', `/media/${f}`).then((r) => this.media.add(r, f.slice(f.lastIndexOf('.') + 1), f)).then(() => this.on.file(f)).finally(() => this.coming.delete(f)));
    return p;
  }
  private filesSoon() { clearTimeout(this.timers.files); this.timers.files = setTimeout(() => void this.exchange(), 800); }
  /** Sends the files that the server lacks and fetches the ones this computer lacks, so that both work alone. */
  private async exchange() {
    if (this.busy) { this.again = true; return; }
    this.busy = true;
    const count = (n: number) => { this.files = n; this.on.state(); };
    try {
      do {
        this.again = false;
        const all = [...mediaIn(this.doc)], here = all.filter((f) => this.media.has(f)), body = JSON.stringify(here);
        const send = here.length ? (JSON.parse((await buffer(await this.request('POST', '/missing', { 'content-length': Buffer.byteLength(body) }, body))).toString()) as string[]) : [], get = all.filter((f) => !here.includes(f));
        let left = send.length + get.length; if (left) count(left);
        for (const f of send) if (here.includes(f)) { const p = this.media.path(f); (await this.request('PUT', `/media/${f}`, { 'content-length': fs.statSync(p).size }, fs.createReadStream(p))).resume(); count(--left); }
        // A teammate may still be sending it: the server says when it has it.
        for (const f of get) { await this.fetch(f).catch((e) => { if (e.message !== '404') throw e; }); count(--left); }
      } while (this.again && this.state === 'online');
      count(0);
    } catch { if (this.state === 'online') { this.files = 0; clearTimeout(this.timers.files); this.timers.files = setTimeout(() => void this.exchange(), 10e3); } } finally { this.busy = false; }
  }
}

function explain(e: Error & { code?: string; errors?: { code?: string }[] }, host: string): string {
  const codes = [e.code, ...(e.errors ?? []).map((x) => x.code)];
  if (codes.includes('CERT_MISMATCH')) return `${host} answered, but it is not the server of your invitation. Ask for a new one.`;
  if (codes.includes('ENOTFOUND') || codes.includes('EAI_AGAIN')) return `No computer called ${host} was found on this network.`;
  if (codes.includes('ECONNREFUSED')) return `${host} was found, but Intrigue is not open there.`;
  return `${host} does not answer. Is Intrigue open there, and allowed by its firewall?`;
}
