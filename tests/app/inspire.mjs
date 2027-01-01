// Links that inspire a page, and videos that play from a moment to another. YouTube is a stand-in that talks like the real one. Usage: node tests/app/inspire.mjs [dark] [small]
import { open, step, end } from './open.mjs';

const small = process.argv.includes('small'), dark = process.argv.includes('dark'), tag = (small ? 'small ' : '') + (dark ? 'dark ' : '');
const a = await open({ role: 'client' }), { page: p, app } = a, shot = (n, w) => a.shot(`${tag}${n}`, w), must = (ok, why) => { if (!ok) throw new Error(why); };
const until = async (read, why) => { for (let i = 0; i < 80; i++) { if (await read()) return; await p.waitForTimeout(100); } throw new Error(why); };
const FILM = 'aaaaaaaaaa1', OTHER = 'aaaaaaaaaa2', REFUSED = 'aaaaaaaaaa3', NAMES = { [FILM]: 'Fog over a cable car', [OTHER]: 'A storm at the summit', [REFUSED]: 'Only on YouTube' };
await app.evaluate(({ protocol, shell, nativeImage }, names) => {
  // A second of the film takes 250 ms.
  const player = `<body style="margin:0;height:100vh;background:linear-gradient(#789,#234)"><script>
    const id = location.pathname.split('/').pop(), q = new URLSearchParams(location.search), say = (m) => parent.postMessage(JSON.stringify({ channel: 'widget', id: 1, ...m }), q.get('origin')); window.t = Number(q.get('start')); window.state = -1; window.calls = []; let on = false;
    addEventListener('message', (e) => { const m = JSON.parse(e.data); if (m.event === 'listening' && !on) { on = true; say({ event: 'initialDelivery', info: { apiInterface: [] } }); say({ event: 'onReady', info: null }); if (id.endsWith('3')) say({ event: 'infoDelivery', info: { playerState: -1, currentTime: 0, videoData: { video_id: id, errorCode: 'auth' } } }); else state = 1; }
      if (m.event === 'command') { calls.push([m.func, ...m.args].join(' ')); if (m.func === 'seekTo') { t = m.args[0]; if (state === 0) state = 1; } if (m.func === 'pauseVideo') state = 2; if (m.func === 'playVideo') state = 1; } });
    setInterval(() => { if (state !== 1) return; t++; if (t >= 60) state = 0; say({ event: 'infoDelivery', info: { currentTime: t, playerState: state } }); }, 250);</script></body>`;
  globalThis.asked = []; globalThis.opened = []; shell.openExternal = async (u) => { globalThis.opened.push(u); };
  const pic = nativeImage.createFromBitmap(Buffer.alloc(320 * 180 * 4, 0x88), { width: 320, height: 180 }).toJPEG(80);
  protocol.handle('https', (r) => { const u = new URL(r.url); globalThis.asked.push(r.url); if (u.host === 'www.youtube-nocookie.com') return new Response(player, { headers: { 'content-type': 'text/html' } }); if (u.pathname === '/oembed') return Response.json({ title: names[new URL(u.searchParams.get('url')).searchParams.get('v')] }); if (u.host === 'i.ytimg.com') return u.pathname.includes('maxres') ? new Response('', { status: 404 }) : new Response(pic, { headers: { 'content-type': 'image/jpeg' } }); return new Response('', { status: 404 }); });
}, NAMES);
const film = (name, root = '.page') => `${root} .inspire.film:has-text("${name}")`, frame = async (id) => { let f; await until(() => (f = p.frames().find((x) => x.url().includes(`/embed/${id}`))), 'no player'); return f; }, show = () => p.$eval('.page .paste', (e) => e.scrollIntoView({ block: 'center' }));
const add = async (text) => { await p.fill('.page .paste', text); await p.press('.page .paste', 'Enter'); }, title = (t) => p.waitForFunction((x) => document.querySelector('.page .title')?.textContent === x, t), toast = (t) => p.waitForSelector(`.toasts >> text=${t}`);
const scene = async (name) => { await p.click(`.outline-list .row.scene:has-text("${name}")`); await title(name); };

await step('the example', async () => {
  await app.evaluate(({ BrowserWindow }, size) => { const w = BrowserWindow.getAllWindows()[0]; w.unmaximize(); w.setContentSize(...size); }, small ? [980, 620] : [1600, 960]);
  await p.fill('.welcome input', 'Ana'); if (dark) await p.click('button:has-text("Dark")'); await p.click('text=Open an example'); await p.waitForSelector('.card', { timeout: 60e3 }); await p.click('.views >> text=Page'); await scene('Through the cloud');
});
await step('links of a scene: a video gets its title and picture, and is not loaded before somebody plays it', async () => {
  await show(); await add('two boats'); await toast('This is not a link'); must(await p.inputValue('.page .paste') === 'two boats', 'the words are lost');
  await add(`https://youtu.be/${FILM}?t=0m10s https://www.youtube.com/watch?v=${OTHER}&t=56 en.wikipedia.org/wiki/Aerial_tramway`); await p.waitForSelector(film(NAMES[FILM])); await p.waitForFunction(() => document.querySelectorAll('.page .screen .pic').length === 2 && [...document.querySelectorAll('.page .screen .pic')].every((i) => i.naturalWidth)); must(await p.inputValue('.page .paste') === '', 'the box is not empty');
  must((await p.innerText(film(NAMES[FILM]))).includes('0:10 to the end'), 'the start of the link is not taken'); const asked = await app.evaluate(() => globalThis.asked); must(!asked.some((u) => u.includes('nocookie')) && !(await p.$('.page iframe')), 'the player is loaded already'); must(asked.every((u) => /^https:\/\/(www\.youtube\.com\/oembed|i\.ytimg\.com\/vi)/.test(u)), asked.join()); await show(); await shot('i1 links');
});
await step('a video plays from its start to its end, once, then again and again', async () => {
  const f = film(NAMES[FILM]); await p.fill(`${f} >> [aria-label="End"]`, '0:05'); await p.press(`${f} >> [aria-label="End"]`, 'Enter'); await toast('The end has to come after the start'); await p.fill(`${f} >> [aria-label="End"]`, 'soon'); await p.press(`${f} >> [aria-label="End"]`, 'Enter'); await toast('Write a moment'); must(await p.inputValue(`${f} >> [aria-label="End"]`) === '0:05', 'the old end is lost');
  await p.fill(`${f} >> [aria-label="End"]`, '14'); await p.press(`${f} >> [aria-label="End"]`, 'Enter'); await p.waitForFunction(() => document.querySelector('.page .screen small')?.textContent === '0:10 to 0:14'); await p.click(`${f} >> button.screen`);
  const v = await frame(FILM); must(v.url().includes('start=10'), v.url()); await until(() => v.evaluate(() => window.state === 2), 'it does not stop'); must(await v.evaluate(() => window.t === 10), 'it does not go back to its start'); must((await v.evaluate(() => window.calls.join())) === 'seekTo 10 true,pauseVideo', await v.evaluate(() => window.calls.join()));
  await p.click(`${f} >> [aria-label="Play again and again"]`); await v.evaluate(() => { window.calls = []; window.state = 1; window.most = 0; setInterval(() => { window.most = Math.max(window.most, window.t); }, 10); }); await until(() => v.evaluate(() => window.calls.filter((c) => c === 'seekTo 10 true').length >= 3), 'it does not start again'); must(await v.evaluate(() => window.most <= 15 && window.state === 1), 'it plays more than its part'); await shot('i2 playing');
});
await step('without an end, again and again starts at the end of the film; only one plays at a time', async () => {
  await p.click(`${film(NAMES[OTHER])} >> button.screen`); const v = await frame(OTHER); await until(async () => (await p.$$('.page iframe')).length === 1, 'two play at once'); await p.click(`${film(NAMES[OTHER])} >> [aria-label="Play again and again"]`); await until(() => v.evaluate(() => window.calls.join() === 'seekTo 56 true,playVideo'), 'it does not start again');
});
await step('a video that YouTube does not play here opens in the browser', async () => {
  await show(); await add(`https://youtu.be/${REFUSED}?t=7`); const f = film(NAMES[REFUSED]); await p.click(`${f} >> button.screen`); await p.click(`${f} >> text=Watch it in the browser`); await until(async () => (await app.evaluate(() => globalThis.opened)).at(-1) === `https://www.youtube.com/watch?v=${REFUSED}&t=7s`, 'not opened'); await show(); await shot('i3 refused');
  await p.click(`${f} >> [aria-label="Only show the link"]`); await p.waitForSelector(`.page .inspire:not(.film):has-text("${NAMES[REFUSED]}")`); must(!(await p.$('.page iframe')), 'it still plays'); await p.click('.page .inspire:has([data-hint^="en.wikipedia"]) a.icon'); await until(async () => (await app.evaluate(() => globalThis.opened)).at(-1) === 'https://en.wikipedia.org/wiki/Aerial_tramway', 'not opened');
});
await step('its words, delete, undo, search', async () => {
  const row = `.page .inspire:not(.film):has-text("${NAMES[REFUSED]}")`; await p.click(`${row} >> [aria-label^="Remove"]`); await until(async () => !(await p.$(row)), 'still there'); await p.click('.toasts >> text=Undo'); await p.waitForSelector(row);
  await p.fill('.page .inspire [data-hint^="en.wikipedia"]', 'How Noor holds the lever'); await p.waitForSelector('.page .inspire .named:has-text("Noor")'); await p.keyboard.press('Control+k'); await p.keyboard.type('holds lever'); await p.click('.hits button, dialog[open] button:has-text("Through the cloud")'); await title('Through the cloud');
});
await step('on a character, a location, a section, a chapter and the story too', async () => {
  for (const [open, name] of [['.shelf .entry:has-text("Noor")', 'Noor'], ['.shelf .entry:has-text("Lower station")', 'Lower station'], ['.outline-list .row:has-text("First ascent")', 'First ascent'], ['.outline-list .row:has-text("The way up")', 'The way up'], ['.outline .row.story', 'Above the Cloud Sea']]) { await p.click(open); await title(name); await add(`https://youtu.be/${FILM}`); await p.waitForSelector(film(NAMES[FILM])); }
});
await step('in the reader: with the title of the scene, and beside it, without turning the page', async () => {
  await scene('Through the cloud'); await p.click('.read-it'); await p.waitForSelector(film(NAMES[FILM], '.lobby')); await shot('i4 lobby'); await p.click('text=The short version'); for (let i = 0; i < 12 && !(await p.$('.read.title .inspire')); i++) { await p.keyboard.press('ArrowRight'); await p.waitForTimeout(150); }
  const now = () => p.innerText('.read h1'), was = await now(); must((await p.$$eval('.read.title :is(.has b span, .inspire a)', (l) => [...new Set(l.map((e) => getComputedStyle(e).color))].join())) === 'rgb(255, 255, 255)', 'words on the picture are not white'); await shot('i5 reader'); await p.click('.read.title .inspire.film button.screen'); await p.waitForSelector('.read.title iframe'); await p.waitForTimeout(400); must(await now() === was, 'the page turned'); must(!(await p.$('.read .paste, .read .moment')), 'it can be changed while reading'); await shot('i6 reader plays');
  await p.keyboard.press('c'); await p.click('.beside .entry:has-text("Noor")'); await p.waitForSelector(film(NAMES[FILM], '.beside')); await shot('i7 beside'); await p.click(`${film(NAMES[FILM], '.beside')} >> button.screen`); await until(async () => (await p.$$('iframe')).length === 1, 'two play at once');
});
await step('nothing covers a button or a text', () => must(!a.crowds.size, [...a.crowds].join('\n')));
await step('no error in the window', () => must(!a.errors.length, a.errors.join('\n')));
await a.quit(); end();
