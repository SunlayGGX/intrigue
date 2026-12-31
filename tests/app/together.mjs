// A server and a client, two real windows: live work, pictures, work apart, a clash and its choice.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { open, step, end, fresh, exe, val } from './open.mjs';

const homeS = fresh(), homeC = fresh(), settings = { server: { port: 4801, adapter: '', every: 120 } }, text = (o, s) => o.page.waitForFunction((x) => document.body.innerText.includes(x), s), must = (ok, why) => { if (!ok) throw new Error(why); };
const png = path.join(homeC, 'sketch.png'); fs.writeFileSync(png, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAoAAAAGCAIAAAB1kpiRAAAAFUlEQVR42mPk+c/AAAMwMeAFI1UaACxHAQU5yq3TAAAAAElFTkSuQmCC', 'base64'));
const media = (dir) => fs.existsSync(path.join(dir, 'media/images')) ? fs.readdirSync(path.join(dir, 'media/images')) : [], sceneTitle = '.page > .title', words = '.page .tiptap', pick = async (o, name) => { await o.page.click(`.outline >> text=${name}`); await o.page.click('.views >> text=Page'); await o.page.waitForSelector(words); };
const until = async (f, why, ms = 15e3) => { for (const t = Date.now(); Date.now() - t < ms; await new Promise((r) => setTimeout(r, 150))) if (await f()) return; throw new Error(why); };
let s = await open({ role: 'server', home: homeS, settings }), c = await open({ role: 'client', home: homeC }), invite = '';
const dbS = s.data, stories = path.join(dbS, 'stories/stories.bin');

await step('client joins with the invitation and sees the story', async () => {
  await s.page.fill('.welcome input', 'Ana'); await s.page.click('text=Open an example'); await s.page.waitForSelector('.card', { timeout: 60e3 });
  await s.page.click('.bar [aria-label="Settings"]'); invite = await s.page.innerText('.invite code'); await s.page.keyboard.press('Escape');
  await c.page.fill('.welcome input >> nth=0', 'Mika'); await c.page.fill('[aria-label="Invitation"]', invite); await c.page.click('.join button'); await c.page.waitForSelector('.net.online', { timeout: 20e3 }); await text(c, 'Pylon nine');
});
await step('a wrong invitation is refused in words', async () => { await c.page.click('.net'); await c.page.click('.status >> text=Settings'); await c.page.fill('[aria-label="Invitation"]', 'nonsense'); await c.page.click('.join button'); must((await c.page.innerText('.join .bad')).length > 10, 'no message'); await c.page.keyboard.press('Escape'); });
await step('all pictures reach the client', () => until(() => media(path.join(homeC, 'copy')).length === media(dbS).length || media(c.data).length === media(dbS).length, `server ${media(dbS).length}, client ${media(c.data).length} / ${media(path.join(homeC, 'copy')).length}`, 40e3));
await step('letters appear on the other screen, with the name of the writer', async () => {
  await pick(s, 'The brake'); await pick(c, 'The brake'); await c.page.click(words); await c.page.keyboard.press('Control+End'); await c.page.keyboard.type(' She counts again.');
  await s.page.waitForFunction(() => document.querySelector('.page .tiptap').innerText.includes('She counts again.')); await s.page.waitForSelector('.caret:has-text("Mika")'); await s.shot('t1 server sees Mika');
});
await step('undo takes back only my own words', async () => {
  await s.page.fill(sceneTitle, 'The old brake'); await c.page.waitForFunction(() => document.querySelector('.page > .title').textContent === 'The old brake');
  await c.page.click(words); await c.page.keyboard.press('Control+z'); await s.page.waitForFunction(() => !document.querySelector('.page .tiptap').innerText.includes('She counts again.')); must(await val(c.page, sceneTitle) === 'The old brake', 'title was undone too');
  await c.page.keyboard.press('Control+y'); await s.page.waitForFunction(() => document.querySelector('.page .tiptap').innerText.includes('She counts again.'));
});
await step('a picture added on the client lands in the database of the server', async () => {
  const before = media(dbS).length, [chooser] = await Promise.all([c.page.waitForEvent('filechooser'), c.page.click('.block [aria-label="Add pictures or videos"], .block .drop')]); await chooser.setFiles(png);
  await until(() => media(dbS).length === before + 1, 'file did not arrive'); await s.page.waitForFunction(() => document.querySelectorAll('.gallery img').length === 2);
  must(!(await s.page.$('.pic.missing')), 'picture missing on the server screen');
});
await step('the server does not save at every change', async () => { must(!fs.existsSync(stories), 'saved too early'); await s.page.click('.net'); await s.page.click('text=Save now'); await until(() => fs.existsSync(stories), 'Save now did nothing'); await s.page.keyboard.press('Escape'); });
await step('a client asks for a save on the server, and sees when it was', async () => {
  const was = fs.statSync(stories).mtimeMs; await c.page.click('.net'); await c.page.waitForSelector('.status dt:has-text("Synced with the server") + dd:has-text("just now")'); await c.shot('t3 status'); await c.page.click('.status >> text=Save now'); await text(c, 'The server saved your work.'); must(fs.statSync(stories).mtimeMs > was, 'the server did not write'); await c.page.waitForSelector('.status dt:has-text("Saved by the server") + dd:has-text("just now")'); await c.page.keyboard.press('Escape');
  const then = fs.statSync(stories).mtimeMs; await c.page.keyboard.press('Control+s'); await until(() => fs.statSync(stories).mtimeMs > then, 'Ctrl+S did nothing');
});
await step('client works alone, and keeps its work after a restart', async () => {
  await s.quit(); await c.page.waitForSelector('.net.offline'); await pick(c, 'Morning shift'); await c.page.fill(sceneTitle, 'Early shift'); await c.page.click(words); await c.page.keyboard.press('Control+End'); await c.page.keyboard.type(' The kettle sings.');
  await pick(c, 'Through the cloud'); await c.page.fill('.page > .hook', 'White, and nothing else.'); await c.page.waitForTimeout(1500); await c.quit();
  c = await open({ role: 'client', home: homeC, data: c.data }); await text(c, 'Early shift'); must(await c.page.$('.net.offline, .net.connecting'), 'not offline'); await c.quit();
});
await step('both sides are merged, and only the real clash is asked', async () => {
  s = await open({ role: 'server', home: homeS, data: dbS }); await text(s, 'The old brake'); await pick(s, 'Morning shift'); await s.page.fill(sceneTitle, 'Dawn shift'); await s.page.click(words); await s.page.keyboard.press('Control+Home'); await s.page.keyboard.type('Rain. '); await pick(s, 'Pylon nine'); await s.page.fill(sceneTitle, 'Pylon ten');
  c = await open({ role: 'client', home: homeC, data: c.data }); await c.page.waitForSelector('.net.online', { timeout: 20e3 }); await text(c, 'Pylon ten'); await text(s, 'Dawn shift');
  await pick(s, 'Through the cloud'); await until(async () => (await val(s.page, '.page > .hook')) === 'White, and nothing else.', 'hook was not merged');
  await pick(s, 'Dawn shift'); const t = await s.page.innerText(words); must(t.includes('Rain.') && t.includes('The kettle sings.'), `text not merged: ${t}`); must(await val(s.page, sceneTitle) === 'Dawn shift', 'server title should show');
});
await step('the clash is settled on the client, everywhere', async () => { if (!(await c.page.$('dialog[open]'))) await c.page.click('.btn.warn'); /* it opens by itself if the window was ready before the server answered */ await text(c, 'Early shift'); await c.shot('t2 clash'); await c.page.click('.version:has-text("while offline") >> text=Use this one'); await text(c, 'All settled'); await c.page.keyboard.press('Escape'); await until(async () => (await val(s.page, sceneTitle)) === 'Early shift', 'choice did not reach the server'); must(!(await s.page.$('.btn.warn')), 'still asked on the server'); });
await step('a comment travels, and is new to the other', async () => { await pick(c, 'One way'); await c.page.click('.tabs >> text=Comments'); await c.page.fill('.composer .field', 'Can we see the rust fall?'); await c.page.click('.composer >> text=Comment'); await pick(s, 'One way'); await s.page.click('.tabs >> text=Comments'); await text(s, 'Can we see the rust fall?'); });
await step('a new invitation locks the old one out', async () => { await s.page.click('.net'); await s.page.click('.status >> text=Settings'); await s.page.click('[aria-label="Replace the invitation"], button:has-text("Replace the invitation")'); await s.page.click('text=Replace it'); await c.page.waitForSelector('.net.offline.problem, .net.connecting.problem', { timeout: 20e3 }); });
await step('no error in either window', async () => { const e = [...s.errors, ...c.errors]; if (e.length) throw new Error(e.join('\n')); });
await step('the installer can ask a running copy to save and quit', async () => {
  await s.page.fill(sceneTitle, 'Last words'); const gone = new Promise((ok) => s.app.process().once('exit', ok)), before = fs.statSync(stories).mtimeMs; await s.page.waitForTimeout(300);
  spawn(exe, ['--quit'], { env: { ...process.env, INTRIGUE_HOME: homeS, INTRIGUE_ROLE: 'server', INTRIGUE_DATA: dbS } }); await Promise.race([gone, new Promise((_, no) => setTimeout(() => no(new Error('still running')), 10e3))]); must(fs.statSync(stories).mtimeMs > before, 'quit without saving');
});
await c.quit(); end();
