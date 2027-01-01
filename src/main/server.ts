// The server: holds the master copy, passes every change on, and stores the pictures and videos of everybody.
import crypto from 'node:crypto';
import fs from 'node:fs';
import https from 'node:https';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { text } from 'node:stream/consumers';
import { WebSocketServer, type WebSocket } from 'ws';
import { Awareness, applyAwarenessUpdate, encodeAwarenessUpdate, removeAwarenessStates } from 'y-protocols/awareness';
import * as Y from 'yjs';
import { isMedia, typeOf, type Media } from './media.ts';
import type { Asks, Duty } from '../core/assistant.ts';
import { ACK, AI, AWARE, FILE, FULL, SAVE, UPDATE, VERSION, bytes, pack } from './wire.ts';

const sha = (s: string) => crypto.createHash('sha256').update(s).digest();

export class Host {
  aware: Awareness;
  private peers = new Set<WebSocket>();
  private http: https.Server | null = null;
  private ws: WebSocketServer | null = null;
  doc: Y.Doc; media: Media; key: string; private pem: { key: string; cert: string }; private onFile: (f: string) => void;
  constructor(doc: Y.Doc, media: Media, identity: { key: string; cert: string; team: string }, onFile: (file: string) => void = () => {}) {
    this.doc = doc; this.media = media; this.key = identity.team; this.pem = identity; this.onFile = onFile;
    this.aware = new Awareness(doc); this.aware.setLocalState(null);
    doc.on('update', (u: Uint8Array, origin: unknown) => this.send(pack(UPDATE, u), origin));
    const ids = new Map<unknown, Set<number>>();
    this.aware.on('update', ({ added, updated, removed }: Record<string, number[]>, origin: unknown) => {
      const own = ids.get(origin) ?? new Set(); ids.set(origin, own);
      added.forEach((i) => own.add(i)); removed.forEach((i) => own.delete(i));
      this.send(pack(AWARE, encodeAwarenessUpdate(this.aware, [...added, ...updated, ...removed])), origin);
    });
    this.left = (p) => { removeAwarenessStates(this.aware, [...(ids.get(p) ?? [])], null); ids.delete(p); };
  }
  private left: (p: WebSocket) => void;
  /** Writes the database. Throws if it cannot. */
  onSave: () => void = () => {};
  savedAt = 0;
  /** The database was written: everybody hears it. */
  saved(at: number) { this.savedAt = at; this.send(this.when()); }
  /** As an age: the clocks of two computers differ. */
  private when(answer: { yours?: boolean; bad?: string } = {}) { return pack(SAVE, new TextEncoder().encode(JSON.stringify({ ago: this.savedAt ? Date.now() - this.savedAt : null, ...answer }))); }
  /** The models of the server: what they answer, and which ones are at work. */
  assistant: ((kind: keyof Asks, ask: never, signal: AbortSignal) => AsyncIterable<string>) | null = null;
  private ai: Record<Duty, string> = { check: '', explain: '' };
  offers(ai: Record<Duty, string>) { if (JSON.stringify(ai) === JSON.stringify(this.ai)) return; this.ai = ai; this.send(this.models()); }
  private models() { return pack(AI, new TextEncoder().encode(JSON.stringify(this.ai))); }
  get count() { return this.peers.size; }
  private send(m: Uint8Array, except?: unknown) { for (const p of this.peers) if (p !== except && p.readyState === 1) p.send(m); }
  /** Tells everybody that a file can be fetched. */
  announce(file: string) { this.send(pack(FILE, new TextEncoder().encode(file))); }

  private allowed(req: IncomingMessage) { const k = /^Bearer (\S+)$/.exec(req.headers.authorization ?? '')?.[1]; return !!k && crypto.timingSafeEqual(sha(k), sha(this.key)); }

  private async answer(req: IncomingMessage, res: ServerResponse) {
    const say = (code: number, body = '') => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(body); };
    if (!this.allowed(req)) return say(401);
    const file = /^\/media\/([\w.]+)$/.exec(req.url ?? '')?.[1];
    if (req.method === 'POST' && req.url === '/missing') {
      if (Number(req.headers['content-length'] ?? Infinity) > 5e6) return say(413);
      const asked: unknown = JSON.parse(await text(req));
      return Array.isArray(asked) ? say(200, JSON.stringify(asked.filter((f) => isMedia(f) && !this.media.has(f)))) : say(400);
    }
    const kind = /^\/ai\/(check|define|explain|sum)$/.exec(req.url ?? '')?.[1] as keyof Asks | undefined;
    if (kind && req.method === 'POST') {
      if (Number(req.headers['content-length'] ?? Infinity) > 5e5) return say(413);
      const ask = JSON.parse(await text(req)) as never, gone = new AbortController(); res.on('close', () => gone.abort());
      try { for await (const part of this.assistant!(kind, ask, gone.signal)) { if (!res.headersSent) res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' }); res.write(part); } res.end(); }
      catch (e) { if (res.headersSent) res.destroy(); else say(503, JSON.stringify((e as Error).message)); }
      return;
    }
    if (!isMedia(file)) return say(404);
    if (req.method === 'PUT') {
      await this.media.add(req, file.slice(file.lastIndexOf('.') + 1), file);
      this.announce(file); this.onFile(file);
      return say(201);
    }
    if (req.method !== 'GET' || !this.media.has(file)) return say(404);
    const p = this.media.path(file);
    res.writeHead(200, { 'content-type': typeOf(file), 'content-length': fs.statSync(p).size });
    fs.createReadStream(p).on('error', () => res.destroy()).pipe(res);
  }

  private join(p: WebSocket) {
    this.peers.add(p);
    let alive = true;
    p.on('pong', () => { alive = true; });
    const beat = setInterval(() => { if (!alive) return p.terminate(); alive = false; p.ping(); }, 20e3);
    p.on('close', () => { clearInterval(beat); this.peers.delete(p); this.left(p); });
    p.on('error', () => p.terminate());
    p.on('message', (raw) => {
      const m = bytes(raw), data = m.subarray(1);
      try {
        if (m[0] === UPDATE) { Y.applyUpdate(this.doc, data, p); p.send(pack(ACK)); }
        else if (m[0] === AWARE) applyAwarenessUpdate(this.aware, data, p);
        else if (m[0] === SAVE) { let bad: string | undefined; try { this.onSave(); } catch (e) { bad = (e as Error).message; } p.send(this.when({ yours: true, bad })); }
      } catch { p.close(1007); }
    });
    p.send(pack(FULL, Y.encodeStateAsUpdate(this.doc))); p.send(this.when()); p.send(this.models());
    const here = [...this.aware.getStates().keys()];
    if (here.length) p.send(pack(AWARE, encodeAwarenessUpdate(this.aware, here)));
  }

  /** Listens on one address, or on every network without `host`. */
  async start(port: number, host?: string): Promise<void> {
    await this.stop();
    const http = https.createServer(this.pem, (req, res) => { this.answer(req, res).catch(() => { if (!res.headersSent) res.writeHead(400); res.end(); }); });
    http.requestTimeout = 0; // a long video over a slow network
    const ws = new WebSocketServer({ noServer: true, maxPayload: 512e6 });
    http.on('upgrade', (req, socket, head) => {
      const no = (code: string) => socket.end(`HTTP/1.1 ${code}\r\nConnection: close\r\n\r\n`);
      if (!this.allowed(req)) return no('401 Unauthorized');
      if (req.url !== `/sync/${VERSION}`) return no('426 Upgrade Required');
      ws.handleUpgrade(req, socket, head, (p) => this.join(p));
    });
    await new Promise<void>((ok, fail) => { http.once('error', fail); http.listen(port, host, () => { http.off('error', fail); http.on('error', () => {}); ok(); }); });
    this.http = http; this.ws = ws;
  }
  async stop() {
    for (const p of this.peers) p.terminate();
    this.ws?.close(); const h = this.http; this.http = this.ws = null;
    if (h) await new Promise((ok) => { h.close(ok); h.closeAllConnections(); });
  }
  /** A new key: everybody needs a new invitation. */
  lock(key: string) { this.key = key; for (const p of this.peers) p.close(4001); }
}
