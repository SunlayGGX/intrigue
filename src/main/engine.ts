// The model that checks the writing and explains passages. It runs on the server only, on that computer only: llama.cpp, listening on 127.0.0.1 with a key nobody else has.
// Downloads are the only time that it goes online, and only when somebody asks for a model.
import { execFile, spawn, type ChildProcess } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import { createServer } from 'node:net';
import path from 'node:path';
import { promisify } from 'node:util';
import { MODELS, promptFor, secondReading, type Asks, type Duty, type Model, type Prompt } from '../core/assistant.ts';

const ENGINE = { version: 'b13852', url: 'https://github.com/ggml-org/llama.cpp/releases/download/b13852/llama-b13852-bin-win-vulkan-x64.zip', sha: 'be9ab01bd55391629e8632b16af314a043e6b228c8ede02118f3bea07b31cdf9', size: 29e6 };
type Get = (url: string, init: { headers: Record<string, string>; signal: AbortSignal }) => Promise<Response>;

/** Downloads a large file and keeps it only if it is byte for byte the expected one. What was already there goes on from where it stopped. */
export async function fetchBig(get: Get, { url, sha, size }: { url: string; sha: string; size: number }, file: string, on: (share: number) => void, signal: AbortSignal) {
  const part = `${file}.part`; let hash = crypto.createHash('sha256'), got = 0;
  if (fs.existsSync(part)) for await (const b of fs.createReadStream(part, { signal })) { hash.update(b as Buffer); got += (b as Buffer).length; }
  const r = await get(url, { headers: got ? { range: `bytes=${got}-` } : {}, signal });
  if (r.status !== 416) { // 416: nothing is missing
    if (!r.ok || !r.body) throw new Error(`The download failed (${r.status}). Try again later.`);
    if (got && r.status !== 206) { hash = crypto.createHash('sha256'); got = 0; }
    const out = fs.createWriteStream(part, { flags: got ? 'a' : 'w' }), broken = new Promise<never>((_ok, fail) => out.once('error', fail)); broken.catch(() => {});
    try { for await (const b of r.body) { hash.update(b); got += b.length; on(Math.min(1, got / size)); if (!out.write(b)) await Promise.race([broken, new Promise((ok) => out.once('drain', ok))]); } } finally { await Promise.race([broken, new Promise<void>((ok) => out.end(ok))]).catch(() => {}); }
    if (out.errored) throw out.errored;
  }
  if (hash.digest('hex') !== sha) { fs.rmSync(part, { force: true }); throw new Error('The download is damaged. Try again.'); }
  fs.renameSync(part, file);
}

interface Running { p: ChildProcess; port: number; key: string; ready: Promise<void> }
export class Engine {
  /** The model for each duty, or none. */
  use: Record<Duty, string> = { check: '', explain: '' };
  coming: { id: string; share: number } | null = null; problem = '';
  private running = new Map<string, Running>(); private stopping: AbortController | null = null; private checked = new Map<string, string>(); private waiting = 0;
  private dir: string; private runtime: string; private get: Get; private on: () => void; private exe?: string[];
  /** `runtime`: the folder of the Visual C++ files that llama.cpp needs and a new Windows does not have. `exe`: another engine and its first arguments, for tests. */
  constructor(dir: string, runtime: string, get: Get, on: () => void, exe?: string[]) { this.dir = dir; this.runtime = runtime; this.get = get; this.on = on; this.exe = exe; }
  private bin() { return path.join(this.dir, ENGINE.version); }
  private file(m: Model) { return path.join(this.dir, 'models', m.file); }
  has(id: string) { const m = MODELS.find((x) => x.id === id); return !!m && fs.existsSync(this.file(m)); }
  /** The model that does this work, if it is ready to. */
  at(duty: Duty) { return this.has(this.use[duty]) ? MODELS.find((m) => m.id === this.use[duty]) : undefined; }

  async download(id: string) {
    const m = MODELS.find((x) => x.id === id); if (!m || this.coming || this.has(id)) return;
    const stop = this.stopping = new AbortController(), step = (share: number) => { const old = this.coming!.share; this.coming!.share = share; if (Math.floor(share * 200) !== Math.floor(old * 200)) this.on(); };
    this.coming = { id, share: 0 }; this.problem = ''; this.on();
    try {
      fs.mkdirSync(path.join(this.dir, 'models'), { recursive: true });
      const { bavail, bsize } = fs.statfsSync(this.dir), part = `${this.file(m)}.part`, need = m.size - (fs.existsSync(part) ? fs.statSync(part).size : 0) + 1e9;
      if (bavail * bsize < need) throw new Error(`Not enough room on the disk: ${(need / 1e9).toFixed(1)} GB are needed in ${this.dir}.`);
      if (!fs.existsSync(this.bin()) && !this.exe) {
        const zip = path.join(this.dir, 'engine.zip'), fresh = path.join(this.dir, 'engine.new');
        await fetchBig(this.get, ENGINE, zip, () => {}, stop.signal);
        fs.rmSync(fresh, { recursive: true, force: true }); fs.mkdirSync(fresh);
        await promisify(execFile)(path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe'), ['-xf', zip, '-C', fresh], { windowsHide: true });
        for (const f of fs.readdirSync(this.runtime)) fs.copyFileSync(path.join(this.runtime, f), path.join(fresh, f));
        fs.renameSync(fresh, this.bin()); fs.rmSync(zip, { force: true });
      }
      await fetchBig(this.get, m, this.file(m), step, stop.signal);
      for (const duty of ['check', 'explain'] as const) if (!this.at(duty) && this.use[duty] !== 'off') this.use[duty] = id;
    } catch (e) { if (!stop.signal.aborted) this.problem = (e as Error).message; } finally { this.coming = null; this.stopping = null; this.on(); }
  }
  /** Stops a download. What is already there is kept for the next try. */
  cancel() { this.stopping?.abort(); }
  async remove(id: string) {
    const m = MODELS.find((x) => x.id === id); if (!m) return;
    await this.quit(id); for (const f of [this.file(m), `${this.file(m)}.part`]) fs.rmSync(f, { force: true, maxRetries: 10, retryDelay: 200 });
    this.on();
  }
  private async quit(id: string) { const r = this.running.get(id); this.running.delete(id); if (r && r.p.exitCode === null) await new Promise((ok) => { r.p.once('exit', ok); r.p.kill(); setTimeout(ok, 5e3); }); }
  /** Models without a duty leave the memory. */
  settle() { this.problem = ''; for (const id of this.running.keys()) if (!Object.values(this.use).includes(id)) void this.quit(id); this.on(); }
  stop() { this.cancel(); for (const r of this.running.values()) r.p.kill(); this.running.clear(); }

  private async start(m: Model): Promise<Running> {
    let r = this.running.get(m.id);
    if (!r) {
      const port = await new Promise<number>((ok, fail) => { const s = createServer().once('error', fail).listen(0, '127.0.0.1', () => { const { port: p } = s.address() as { port: number }; s.close(() => ok(p)); }); });
      const key = crypto.randomBytes(24).toString('hex'), [exe, ...first] = this.exe ?? [path.join(this.bin(), 'llama-server.exe')];
      // Two questions at a time share the memory; after ten quiet minutes the model leaves it until the next one.
      const args = [...first, '-m', this.file(m), '--host', '127.0.0.1', '--port', String(port), '--no-ui', '--no-slots', '--offline', '--cache-ram', '0', '--sleep-idle-seconds', '600', '-c', '32768', '-np', '2', '--kv-unified', '--reasoning', 'off'];
      const p = spawn(exe, args, { stdio: 'ignore', windowsHide: true, env: { ...process.env, LLAMA_API_KEY: key } });
      const again = this.running.get(m.id); if (again) { p.kill(); await again.ready; return again; }
      const gone = new Promise<never>((_ok, fail) => { const f = () => { if (this.running.get(m.id)?.p === p) this.running.delete(m.id); fail(new Error(`${m.name} could not start on the server. It may need more memory than there is: pick a smaller one in the settings.`)); }; p.once('exit', f); p.once('error', f); });
      const up = (async () => { for (let i = 0; i < 1200; i++) { if (await new Promise((ok) => http.get({ host: '127.0.0.1', port, path: '/health', agent: false }, (x) => { x.resume(); ok(x.statusCode === 200); }).on('error', () => ok(false)))) return; await new Promise((ok) => setTimeout(ok, 250)); } p.kill(); throw new Error('The model takes too long to start on the server.'); })();
      gone.catch(() => {}); up.catch(() => {});
      this.running.set(m.id, r = { p, port, key, ready: Promise.race([up, gone]) }); r.ready.catch(() => {});
    }
    await r.ready; return r;
  }

  /** Asks the model; gives the answer in pieces, as it is written. Leaving the loop, or `signal`, stops the model. */
  async *ask<D extends keyof Asks>(kind: D, ask: Asks[D], signal: AbortSignal): AsyncGenerator<string> {
    const duty: Duty = kind === 'check' ? 'check' : 'explain', m = this.at(duty); if (!m) throw new Error('The server has no model for this. Pick one in its settings.');
    const prompt = promptFor(kind, ask), same = crypto.createHash('sha256').update(m.id + JSON.stringify(prompt.messages)).digest('hex'), known = kind === 'check' ? this.checked.get(same) : undefined;
    if (known !== undefined) { yield known; return; }
    if (this.waiting >= 30) throw new Error('The server has too much to do. Try again in a minute.');
    this.waiting++;
    try {
      if (!prompt.schema) { yield* this.say(m, prompt, signal); return; }
      const whole = async (p: Prompt) => { let s = ''; for await (const t of this.say(m, p, signal)) s += t; return s; };
      let all = await whole(prompt); if (kind !== 'check') { yield all; return; }
      const again = secondReading((ask as Asks['check']).text.slice(0, 6000), all); if (again) all = again.keep(await whole(again.prompt));
      this.checked.set(same, all); if (this.checked.size > 2000) this.checked.delete(this.checked.keys().next().value!); yield all;
    } finally { this.waiting--; }
  }
  private async *say(m: Model, { messages, schema, free, most }: Prompt, signal: AbortSignal): AsyncGenerator<string> {
    const body = JSON.stringify({ messages, max_tokens: most, stream: true, ...(schema && { response_format: { type: 'json_schema', json_schema: { name: 'answer', strict: true, schema } } }), ...(schema && !free ? { temperature: 0 } : { temperature: 0.6, top_p: 0.95, top_k: 64 }) });
    const post = async () => { const r = await this.start(m); signal.throwIfAborted(); return new Promise<http.IncomingMessage>((ok, fail) => { http.request({ host: '127.0.0.1', port: r.port, method: 'POST', path: '/v1/chat/completions', agent: false, signal, headers: { 'content-type': 'application/json', authorization: `Bearer ${r.key}` } }, ok).on('error', fail).end(body); }); };
    // A model that crashed since the last question starts again, once.
    const res = await post().catch(async (e: NodeJS.ErrnoException) => { if (!['ECONNREFUSED', 'ECONNRESET'].includes(e.code ?? '') || signal.aborted) throw e; await this.quit(m.id); return post(); });
    if (res.statusCode !== 200) { res.resume(); throw new Error(`The model on the server refused the question (${res.statusCode}).`); }
    let rest = '', whole = false; res.setEncoding('utf8');
    for await (const part of res) {
      const lines = (rest + part).split('\n'); rest = lines.pop()!;
      for (const l of lines) { if (!l.startsWith('data: ')) continue; if (l.startsWith('data: [DONE]')) { whole = true; continue; } const x = JSON.parse(l.slice(6)) as { choices?: { delta?: { content?: string } }[] }, t = x.choices?.[0]?.delta?.content; if (t) yield t; }
    }
    if (!whole) throw new Error('The model on the server stopped in the middle of its answer.');
  }
}
