// The writing assistant of the server, with a stand-in for llama.cpp: downloads, answers, and what reaches the clients.
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import fs from 'node:fs';
import type { Server } from 'node:https';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import * as Y from 'yjs';
import { MODELS } from '../src/core/assistant.ts';
import { schema } from '../src/core/schema.ts';
import { certFingerprint, makeCertificate } from '../src/main/cert.ts';
import { Engine, fetchBig } from '../src/main/engine.ts';
import { Link } from '../src/main/link.ts';
import { Media } from '../src/main/media.ts';
import { Host } from '../src/main/server.ts';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'intrigue-ai-')), log = path.join(tmp, 'asked.txt'), all: Engine[] = [], ends: (() => unknown)[] = [];
process.env.FAKE_LOG = log;
after(async () => { all.forEach((e) => e.stop()); for (const f of ends) await f(); await new Promise((r) => setTimeout(r, 200)); fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 10 }); });
const never = new AbortController().signal, asked = () => (fs.existsSync(log) ? fs.readFileSync(log, 'utf8').trim().split('\n') : []);
const until = async (f: () => unknown) => { for (let i = 0; i < 400; i++) { if (f()) return; await new Promise((r) => setTimeout(r, 25)); } throw new Error(`Never happened: ${f}`); };
const all_ = async (g: AsyncIterable<string>) => { let s = ''; for await (const x of g) s += x; return s; };
function engine(name: string, ...models: string[]) {
  const dir = path.join(tmp, name), e = new Engine(dir, tmp, fetch, () => {}, [process.execPath, path.resolve('tests/app/fake-engine.mjs')]); all.push(e);
  fs.mkdirSync(path.join(dir, 'models'), { recursive: true }); for (const id of models) fs.writeFileSync(path.join(dir, 'models', MODELS.find((m) => m.id === id)!.file), 'x');
  return e;
}

test('a large download goes on where it stopped, and only the exact file is kept', async () => {
  const whole = randomBytes(300_000), sha = createHash('sha256').update(whole).digest('hex'), file = path.join(tmp, 'model.gguf'), want = { url: 'x', sha, size: whole.length }, ranges: (string | undefined)[] = [];
  const serve = (cut: number, resume = true) => async (_u: string, { headers }: { headers: Record<string, string> }) => { const from = resume ? Number(/\d+/.exec(headers.range ?? '')?.[0] ?? 0) : 0; ranges.push(headers.range); if (from >= whole.length) return new Response(null, { status: 416 }); let at = from; return new Response(new ReadableStream({ pull(c) { if (at >= cut) return cut < whole.length ? c.error(new Error('line cut')) : c.close(); c.enqueue(whole.subarray(at, at += 50_000)); } }), { status: from ? 206 : 200 }); };
  await assert.rejects(fetchBig(serve(100_000), want, file, () => {}, never), /line cut/); assert.ok(!fs.existsSync(file)); const kept = fs.statSync(`${file}.part`).size; assert.ok(kept > 0 && kept <= 100_000);
  const seen: number[] = []; await fetchBig(serve(whole.length), want, file, (s) => seen.push(s), never); assert.equal(ranges[1], `bytes=${kept}-`); assert.deepEqual(fs.readFileSync(file), whole); assert.equal(seen.at(-1), 1); assert.ok(!fs.existsSync(`${file}.part`));
  fs.renameSync(file, `${file}.part`); await fetchBig(serve(whole.length), want, file, () => {}, never); assert.deepEqual(fs.readFileSync(file), whole); // it was whole already
  fs.writeFileSync(`${file}.part`, whole.subarray(0, 1000)); await fetchBig(serve(whole.length, false), want, file, () => {}, never); assert.deepEqual(fs.readFileSync(file), whole); // a server that cannot go on starts over
  await assert.rejects(fetchBig(serve(whole.length), { ...want, sha: '0'.repeat(64) }, path.join(tmp, 'bad'), () => {}, never), /damaged/); assert.ok(!fs.existsSync(path.join(tmp, 'bad')) && !fs.existsSync(path.join(tmp, 'bad.part')));
  await assert.rejects(fetchBig(async () => new Response('no', { status: 404 }), want, path.join(tmp, 'none'), () => {}, never), /404/);
});

test('the model starts when it is asked, answers in pieces, and remembers a text it has checked', async () => {
  const e = engine('one', 'gemma-4-12b'); await assert.rejects(all_(e.ask('check', { text: 'x', names: [] }, never)), /no model/); e.use = { check: 'gemma-4-12b', explain: 'gemma-4-12b' };
  const before = asked().length, one = await all_(e.ask('check', { text: 'He goed home tehn, slowly.', names: ['Noor'] }, never)); assert.deepEqual(JSON.parse(one).mistakes.map((m: { fix: string }) => m.fix), ['then', 'went']);
  assert.equal(await all_(e.ask('check', { text: 'He goed home tehn, slowly.', names: ['Noor'] }, never)), one); assert.equal(asked().length, before + 2, 'read twice, then answered from memory'); await all_(e.ask('check', { text: 'Home tehn.', names: [] }, never)); assert.equal(asked().length, before + 3, 'spelling is not read twice');
  const parts: string[] = []; for await (const p of e.ask('explain', { context: 'c', quote: 'lever', line: 'the lever', turns: [{ me: false, text: 'a' }, { me: true, text: 'why?' }] }, never)) parts.push(p); assert.ok(parts.length > 5); assert.match(parts.join(''), /Asked 2 times/);
  await assert.rejects(all_(e.ask('explain', { context: '', quote: 'die now', line: 'die now', turns: [] }, never))); await new Promise((r) => setTimeout(r, 100)); assert.match(await all_(e.ask('define', { word: 'pylon', line: '' }, never)), /^\[noun\]/); // it comes back after a crash
  await e.remove('gemma-4-12b'); assert.ok(!e.has('gemma-4-12b')); assert.equal(e.at('check'), undefined);
});

test('two questions while the model is still starting: both get an answer, from one model', async () => {
  const e = engine('both', 'gemma-4-12b'); e.use = { check: 'gemma-4-12b', explain: 'gemma-4-12b' };
  const [one, two] = await Promise.all([all_(e.ask('check', { text: 'He goed.', names: [] }, never)), all_(e.ask('define', { word: 'pylon', line: '' }, never))]); assert.match(one, /went/); assert.match(two, /^\[noun\]/);
});

test('clients ask the server, hear which models it has, and stop what they do not want any more', async () => {
  const e = engine('two', 'gemma-4-e2b'), pem = makeCertificate(), h = new Host(new Y.Doc(), new Media(path.join(tmp, 'media')), { ...pem, team: 'k'.repeat(32) }); h.assistant = (k, a, s) => e.ask(k, a, s); await h.start(0, '127.0.0.1'); ends.push(() => { h.aware.destroy(); return h.stop(); });
  const to = { host: '127.0.0.1', port: ((h as unknown as { http: Server }).http.address() as AddressInfo).port, key: h.key, pin: certFingerprint(pem.cert) }, l = new Link(new Y.Doc(), new Y.Doc(), new Media(path.join(tmp, 'copy')), schema, () => 'Ana', { state() {}, aware() {}, file() {}, conflicts() {} }); ends.unshift(() => l.close());
  await assert.rejects(all_(l.ask('define', { word: 'x', line: '' }, never)), /not connected/); l.connect(to); await until(() => l.state === 'online'); assert.deepEqual(l.ai, { check: '', explain: '' });
  await assert.rejects(all_(l.ask('define', { word: 'x', line: '' }, never)), /no model for this/);
  e.use = { check: 'off', explain: 'gemma-4-e2b' }; h.offers({ check: '', explain: 'Gemma 4 E2B' }); await until(() => l.ai.explain === 'Gemma 4 E2B');
  let pieces = 0; for await (const _ of l.ask('explain', { context: '## Glossary of the team\n- Pylon: a tower', quote: 'é', line: 'été', turns: [] }, never)) pieces++; assert.ok(pieces > 1, 'in pieces');
  assert.deepEqual(JSON.parse(await all_(l.ask('sum', { kind: 'scene', text: 'The radio hisses.' }, never))), { title: 'The hissing radio.', line: 'Noor hears a voice.' });
  await assert.rejects(all_(l.ask('explain', { context: 'x'.repeat(600_000), quote: '', line: '', turns: [] }, never)));
  const stop = new AbortController(), wait = assert.rejects((async () => { for await (const _ of l.ask('explain', { context: '', quote: 'long', line: '', turns: [] }, stop.signal)) stop.abort(); })()); await wait; await until(() => asked().includes('"stopped"'));
  const r = await fetch(`https://127.0.0.1:${to.port}/ai/check`, { method: 'POST' }).catch(() => null); assert.equal(r, null, 'an unknown certificate is refused by others');
  h.offers({ check: '', explain: '' }); await until(() => !l.ai.explain);
});
