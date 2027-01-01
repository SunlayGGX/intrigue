// A real server and real clients, over TLS on this computer.
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import fs from 'node:fs';
import type { Server } from 'node:https';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { after, test } from 'node:test';
import * as Y from 'yjs';
import { bodyOf, createStory, insert, patch, readAll } from '../src/core/model.ts';
import { readBody, writeBody } from '../src/core/merge.ts';
import { schema } from '../src/core/schema.ts';
import { plainText } from '../src/core/text.ts';
import { certFingerprint, inviteOf, makeCertificate, readInvite } from '../src/main/cert.ts';
import { readDoc, readSafe, writeDoc } from '../src/main/disk.ts';
import { Link } from '../src/main/link.ts';
import { Media, mediaIn } from '../src/main/media.ts';
import { Host } from '../src/main/server.ts';
import { download, installerArgs, intact, newer } from '../src/main/update.ts';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'intrigue-')), me = { name: 'Ana', color: '#000000' }, open: Link[] = [], hosts: Host[] = [];
after(async () => { open.forEach((l) => l.close()); await Promise.all(hosts.map((h) => { h.aware.destroy(); return h.stop(); })); fs.rmSync(tmp, { recursive: true, force: true }); });
const until = async (f: () => unknown, what = String(f)) => { for (let i = 0; i < 400; i++) { if (f()) return; await new Promise((r) => setTimeout(r, 25)); } throw new Error(`Never happened: ${what}`); };
const pem = makeCertificate(), pin = certFingerprint(pem.cert);
let n = 0;

async function host(doc = new Y.Doc()) { const h = new Host(doc, new Media(path.join(tmp, `server${n++}`)), { ...pem, team: 'k'.repeat(32) }); hosts.push(h); await h.start(0, '127.0.0.1'); // 0: Windows picks a free port
  return { h, to: { host: '127.0.0.1', port: ((h as unknown as { http: Server }).http.address() as AddressInfo).port, key: h.key, pin } }; }
function client(name = 'Ana') {
  const seen = { conflicts: 0, files: [] as string[], aware: 0 }, l = new Link(new Y.Doc(), new Y.Doc(), new Media(path.join(tmp, `client${n++}`)), schema, () => name, { state() {}, aware() { seen.aware++; }, file: (f) => seen.files.push(f), conflicts: (c) => { seen.conflicts += c; } });
  open.push(l); return { l, seen, media: (l as unknown as { media: Media }).media };
}
const text = (d: Y.Doc, id: string) => plainText(readBody(bodyOf(d, 'scenes', id))).trim(), para = (...t: string[]) => ({ type: 'doc', content: t.map((x) => ({ type: 'paragraph', content: [{ type: 'text', text: x }] })) });

test('live changes travel both ways, work done offline is merged, clashes are reported', async () => {
  const { h, to } = await host(), a = client('Ana'), b = client('Ben');
  const { scene } = createStory(a.l.doc, 'Offline first', 1, me); writeBody(schema, bodyOf(a.l.doc, 'scenes', scene)!, para('One two.', 'Three.'));
  a.l.connect(to); await until(() => h.doc.getMap('scenes').size === 1);
  b.l.connect(to); await until(() => b.l.doc.getMap('scenes').size === 1);
  patch(b.l.doc, 'scenes', scene, { title: 'From Ben' }); await until(() => readAll(a.l.doc).scenes.get(scene)!.title === 'From Ben');
  await until(() => readAll(b.l.base).scenes.get(scene)!.title === 'From Ben');
  b.l.close(); assert.equal(b.l.state, 'none');
  patch(b.l.doc, 'scenes', scene, { title: 'Ben, offline', hook: 'a hook' }); writeBody(schema, bodyOf(b.l.doc, 'scenes', scene)!, para('One two, says Ben.', 'Three.'));
  patch(a.l.doc, 'scenes', scene, { title: 'Ana, online' }); writeBody(schema, bodyOf(a.l.doc, 'scenes', scene)!, para('One two.', 'Three!', 'Four.')); await until(() => text(h.doc, scene).includes('Four.'));
  b.l.connect(to); await until(() => b.seen.conflicts === 1); await until(() => readAll(a.l.doc).scenes.get(scene)!.hook === 'a hook');
  for (const d of [h.doc, a.l.doc, b.l.doc]) { assert.equal(readAll(d).scenes.get(scene)!.title, 'Ana, online'); assert.equal(text(d, scene), 'One two, says Ben.\nThree!\nFour.'); assert.equal(readAll(d).conflicts.size, 1); }
  // Coming back again without having touched anything asks nothing.
  b.l.close(); b.l.connect(to); await until(() => b.l.state === 'online'); assert.equal(b.seen.conflicts, 1); assert.equal(readAll(h.doc).conflicts.size, 1);
});

test('a server that lost its last minutes gets them back from the clients', async () => {
  const { h, to } = await host(), a = client(), { scene } = createStory(a.l.doc, 'S', 1, me);
  a.l.connect(to); await until(() => h.doc.getMap('scenes').size === 1); const saved = new Y.Doc(); Y.applyUpdate(saved, Y.encodeStateAsUpdate(h.doc));
  patch(a.l.doc, 'scenes', scene, { title: 'not saved by the server' }); await until(() => readAll(h.doc).scenes.get(scene)!.title);
  await h.stop(); const again = new Host(saved, h.media, { ...pem, team: h.key }); hosts.push(again); await again.start(to.port, '127.0.0.1');
  await until(() => readAll(again.doc).scenes.get(scene)!.title === 'not saved by the server'); assert.equal(readAll(again.doc).conflicts.size, 0);
});

test('a client asks the server to save, and everybody hears when it did', async () => {
  const { h, to } = await host(), a = client('Ana'), b = client('Ben'), { scene } = createStory(a.l.doc, 'S', 1, me); let written = '';
  h.onSave = () => { written = readAll(h.doc).scenes.get(scene)!.title; h.saved(Date.now()); };
  a.l.connect(to); await until(() => a.l.syncedAt); assert.equal(a.l.savedAt, 0, 'never saved yet'); b.l.connect(to); await until(() => b.l.state === 'online');
  patch(a.l.doc, 'scenes', scene, { title: 'Just typed' }); await a.l.save();
  assert.equal(written, 'Just typed', 'saved without the last change'); assert.ok(Date.now() - a.l.savedAt < 2000); await until(() => b.l.savedAt);
  h.onSave = () => { throw new Error('the disk is full'); }; await assert.rejects(a.l.save(), /could not save: the disk is full/); assert.equal(a.l.state, 'online');
  const lost = a.l.save(); a.l.close(); await assert.rejects(lost, /connection to the server was lost/); assert.ok(a.l.syncedAt, 'forgot when it was in step');
});

test('pictures reach the server and the other clients, whole', async () => {
  const { h, to } = await host(), a = client(), b = client(), data = randomBytes(3e6), { story, scene } = createStory(a.l.doc, 'S', 1, me);
  const file = await a.media.add(Readable.from([data]), 'png');
  insert(a.l.doc, 'pins', { story, on: scene, kind: 'image', file, text: '', job: 'all', ord: 1, by: 'Ana', at: 1 });
  assert.deepEqual([...mediaIn(a.l.doc)], [file]);
  b.l.connect(to); a.l.connect(to);
  await until(() => h.media.has(file)); await until(() => b.seen.files.includes(file)); assert.ok(fs.readFileSync(b.media.path(file)).equals(data)); await until(() => !a.l.files && !b.l.files);
  await assert.rejects(h.media.add(Readable.from([Buffer.from('other')]), 'png', file), /damaged/); await assert.rejects(a.media.add(Readable.from([data]), 'exe'), /cannot show/);
});

test('a wrong key, a wrong certificate and a replaced invitation are refused, in words', async () => {
  const { h, to } = await host(), a = client(), b = client(), c = client();
  a.l.connect({ ...to, key: 'wrong' }); await until(() => /refused/.test(a.l.problem)); a.l.connect({ ...to, pin: 'x'.repeat(43) }); await until(() => /not the server/.test(a.l.problem));
  c.l.connect({ ...to, port: 1 }); await until(() => /not open/.test(c.l.problem)); c.l.close();
  b.l.connect(to); await until(() => b.l.state === 'online'); h.lock('z'.repeat(32)); await until(() => /new one/.test(b.l.problem));
  assert.equal(h.doc.getMap('stories').size, 0);
});

test('invitations and versions are read strictly', () => {
  const a = { host: 'STUDIO-PC', port: 4790, key: 'k'.repeat(32), pin }; assert.deepEqual(readInvite(` ${inviteOf(a)}\n`), a); assert.equal(readInvite(inviteOf({ ...a, host: '[fe80::1]' }))!.host, '[fe80::1]');
  for (const bad of ['', 'STUDIO-PC:4790', `STUDIO-PC:99999#${a.key}.${pin}`, `a b:1#${a.key}.${pin}`]) assert.equal(readInvite(bad), null);
  assert.ok(newer('0.10.0', '0.9.9')); assert.ok(!newer('0.1.0', '0.1.0')); assert.ok(!newer('1.0.0-beta', '0.1.0'));
});

test('files on disk survive damage', () => {
  const f = path.join(tmp, 'a', 'x.bin'), d = new Y.Doc(); createStory(d, 'Kept', 1, me); writeDoc(f, d); assert.equal(readDoc(f).getMap('stories').size, 1);
  fs.writeFileSync(f, 'garbage'); assert.equal(readDoc(f).getMap('stories').size, 0); assert.equal(fs.readdirSync(path.dirname(f)).filter((x) => x.includes('unreadable')).length, 1); assert.equal(readSafe(f, String), null);
});

test('an update is kept only if its checksum matches', async () => {
  const body = Buffer.from('installer'), digest = `sha256:${createHash('sha256').update(body).digest('hex')}`, get = async () => new Response(body), file = path.join(tmp, 'setup.exe'), o = { version: '1.0.0', url: 'x', size: body.length };
  await download(get, { ...o, digest }, file, () => {}); assert.equal(fs.readFileSync(file, 'utf8'), 'installer');
  await assert.rejects(download(get, { ...o, digest: `sha256:${'0'.repeat(64)}` }, file, () => {}), /damaged/); assert.ok(!fs.existsSync(file)); assert.ok(!(await intact(file, digest)));
  fs.writeFileSync(file, body); assert.ok(await intact(file, digest)); fs.appendFileSync(file, '!'); assert.ok(!(await intact(file, digest))); // changed since it was downloaded
  assert.ok(installerArgs('window').includes('/RELAUNCH')); assert.ok(installerArgs('hidden').includes('/HIDDEN')); assert.ok(!installerArgs('closed').includes('/RELAUNCH'));
  await assert.rejects(download(get, o, file, () => {}), /no checksum/);
});
