// Dialogue: who speaks next, stage directions, picking who speaks, and copying lines with their speakers, in the app, to other programs and from the reader.
//   node tests/app/talk.mjs [dark] [small]   one at a time: Windows has only one clipboard
import { open, step, end, menus } from './open.mjs';

const dark = process.argv.includes('dark') ? 'dark ' : '', small = process.argv.includes('small') ? 'small ' : '', a = await open({ role: 'client' }), { page: p, app, shot } = a, k = p.keyboard, must = (ok, why) => { if (!ok) throw new Error(why); };
if (small) { await app.evaluate(({ BrowserWindow: W }) => { const w = W.getAllWindows()[0]; w.unmaximize(); w.setContentSize(1000, 640); }); await p.waitForFunction(() => innerWidth < 1100); }
const lines = () => p.$$eval('.page .tiptap p', (l) => l.filter((e) => e.textContent).map((e) => { const s = e.closest('.speech'); return s?.matches('.act-line') ? `[${e.textContent}]` : s ? `${s.querySelector('.speaker > button').textContent}: ${e.textContent}` : e.textContent; }).join(' | '));
const be = async (want, why) => { let got; for (let i = 0; i < 20; i++) { if ((got = await lines()) === want) return; await p.waitForTimeout(100); } throw new Error(`${why}: ${got}`); };
const empty = () => app.evaluate(({ clipboard: c }) => c.writeText('nothing was copied'));
const clip = async () => { await p.waitForTimeout(150); return app.evaluate(async ({ clipboard: c }) => { const text = await c.readText(), h = await (await c.read())[0].getType('text/html'); return { text: text.replace(/\r/g, ''), html: typeof h === 'string' ? h : await h.text() }; }); };
const who = '.tiptap .speech >> nth=0 >> .speaker > button', names = () => p.$$eval('.menu:popover-open .whose', (l) => l.map((e) => e.lastChild.textContent).join()), put = async (...l) => { await p.click('.page .tiptap'); await k.press('Control+a'); await k.press('Delete'); for (const t of l) { /* out of the dialogue */ if (t !== l[0] && t[0] !== '/') for (let i = 0; i < 2; i++) await k.press('Enter'); await k.type(t); await k.press('Enter'); } };
const scene = async () => { await p.hover('.outline-list .row.head >> nth=-1'); await p.click('.outline-list .row.head >> nth=-1 >> .icon'); await p.click('.views >> text=Page'); };

await step('a story with three characters, two of them in the scene', async () => {
  await p.fill('.welcome input >> nth=0', 'Ana'); await p.click('text=New story'); if (dark) { await p.click('.bar [aria-label="Settings"]'); await p.click('.settings >> text=Dark'); await k.press('Escape'); }
  await p.click('.outline footer >> text=Section'); await scene(); await p.fill('.page > .title', 'Night boat');
  await put('/Mira: Who is there?'); await p.click(who); await p.waitForSelector('.menu:popover-open >> text=Nobody is here yet'); await shot(`${dark}${small}t0 nobody`); await k.press('Escape');
  await p.click('.facts >> text=Who is here?'); for (const n of ['Mira', 'Noor', 'Ilan']) { await p.fill('.menu:popover-open [aria-label="Name of a new character"]', n); await k.press('Enter'); await p.waitForSelector(`.facts .who:has-text("${n}")`); }
  await p.click('.menu:popover-open >> .item:has-text("Ilan")'); await p.waitForFunction(() => !document.querySelector('.facts .who:not(.gone):not(.ask)')?.textContent.includes('Ilan')); await k.press('Escape');
});
await step('who speaks: one of the characters in the scene, or a typed name', async () => {
  await p.click(who); await p.waitForSelector('.menu:popover-open .whose'); must(await names() === 'Mira,Noor', `offers ${await names()}`); must((await p.$$eval('.menu:popover-open .item.on .whose', (l) => l.map((e) => e.lastChild.textContent).join())) === 'Mira', 'who speaks now is not marked'); await shot(`${dark}${small}t1 speakers`);
  await p.click('.menu:popover-open >> .item:has-text("Noor")'); await be('NOOR: Who is there?', 'another character'); must(!(await p.$('.menu:popover-open')), 'the list stays open'); await k.type(' Hey!'); await be('NOOR: Who is there? Hey!', 'goes on writing at the end of the line');
  await p.click(who); await p.fill('.menu:popover-open input', 'Radio'); await k.press('Enter'); await be('RADIO: Who is there? Hey!', 'a typed name'); await p.click(who); await p.waitForSelector('.menu:popover-open input'); must(await p.inputValue('.menu:popover-open input') === 'RADIO' && !(await p.$('.menu:popover-open .item.on')), 'the typed name is not there to correct'); await k.press('Escape');
  await p.click('.page .tiptap .speech p'); await k.press('Control+z'); await be('NOOR: Who is there? Hey!', 'undo');
});
await step('Enter: the next character of the scene speaks, round and round', async () => {
  await put('/Mira: One.'); await k.type('Two.'); await k.press('Enter'); await k.type('Three.'); await be('MIRA: One. | NOOR: Two. | MIRA: Three.', 'the next one'); await k.press('Shift+Enter'); await k.type('Four.'); await be('MIRA: One. | NOOR: Two. | MIRA: Three.Four.', 'a new line of the same character');
  await k.press('Enter'); await k.type('/Mira: Five.'); await be('MIRA: One. | NOOR: Two. | MIRA: Three.Four. | MIRA: Five.', 'another one by name'); await k.press('Enter'); await k.press('Backspace'); await k.type(' Six.'); await be('MIRA: One. | NOOR: Two. | MIRA: Three.Four. | MIRA: Five. Six.', 'taken back');
  await k.press('Home'); for (let i = 0; i < 5; i++) await k.press('ArrowRight'); await k.press('Enter'); await be('MIRA: One. | NOOR: Two. | MIRA: Three.Four. | MIRA: Five. | NOOR:  Six.', 'the rest of a line'); await k.press('Backspace'); await be('MIRA: One. | NOOR: Two. | MIRA: Three.Four. | MIRA: Five. Six.', 'joined again');
});
await step('stage directions, inside a line and between lines', async () => {
  const hint = () => p.$eval('.tiptap .node-speech.is-empty', (e) => getComputedStyle(e, '::after').content);
  await put('/Mira: (lifts the lamp) Who is there?'); must((await p.$$eval('.tiptap .act', (l) => l.map((e) => e.textContent).join())) === '(lifts the lamp)', 'not marked in the line'); must((await hint()).includes('stage direction'), `no hint: ${await hint()}`); await shot(`${dark}${small}t3 next`);
  await k.press('Enter'); must((await hint()).includes('normal text'), `no hint: ${await hint()}`); await shot(`${dark}${small}t4 direction`); await k.type('Noor closes the door.'); await k.press('Enter'); await k.type('Only me.'); await be('MIRA: (lifts the lamp) Who is there? | [Noor closes the door.] | NOOR: Only me.', 'the next one after who spoke last');
  await k.press('Enter'); await k.press('Enter'); await k.press('Enter'); await k.type('Rain.'); await be('MIRA: (lifts the lamp) Who is there? | [Noor closes the door.] | NOOR: Only me. | Rain.', 'out of the dialogue'); await shot(`${dark}${small}t5 directions`);
  await p.click('.tiptap .act-line .speaker > button'); await p.waitForSelector('.menu:popover-open .item.on:has-text("Stage direction")'); await p.click('.menu:popover-open >> .item:has-text("Mira")'); await be('MIRA: (lifts the lamp) Who is there? | MIRA: Noor closes the door. | NOOR: Only me. | Rain.', 'somebody says it');
  await p.click('.tiptap .speech >> nth=1 >> .speaker > button'); await p.click('.menu:popover-open >> .item:has-text("Stage direction")'); await be('MIRA: (lifts the lamp) Who is there? | [Noor closes the door.] | NOOR: Only me. | Rain.', 'nobody says it');
  await p.click('.tiptap .speech:has-text("Who is there?") p'); await p.waitForTimeout(250); /* ProseMirror takes back a jump to the start of the page in the first 200 ms */ for (const x of ['Home', 'Shift+ArrowDown', 'Shift+ArrowDown', 'Shift+End', 'Control+c']) await k.press(x); must((await clip()).text === 'MIRA: (lifts the lamp) Who is there?\n\nNoor closes the door.\n\nNOOR: Only me.', `copied: ${(await clip()).text}`);
  await p.click('.tiptap p:has-text("Rain.")'); await k.press('End'); await k.press('Control+v'); await be(`MIRA: (lifts the lamp) Who is there? | [Noor closes the door.] | NOOR: Only me. | Rain. | MIRA: (lifts the lamp) Who is there? | [Noor closes the door.] | NOOR: Only me.`, 'pasted'); await k.press('Control+z'); await k.press('End'); await k.press('Enter'); await k.type('/Mira: Hm.'); await k.press('Enter');
  await p.click('.read-it'); await p.click('.read >> text=The whole story'); for (let i = 0; i < 6 && !(await p.$('.say-it .act-line')); i++) { await k.press('ArrowRight'); await p.waitForTimeout(500); }
  const seen = await p.$$eval('.say-it .speech', (l) => l.map((e) => `${e.matches('.act-line') ? 'nobody' : e.querySelector('b').textContent}/${e.querySelector('.act')?.textContent ?? ''}/${e.textContent}`).join(' | ')); must(seen === 'MIRA/(lifts the lamp)/MIRA(lifts the lamp) Who is there? | nobody//Noor closes the door. | NOOR//NOOROnly me. | MIRA//MIRAHm.', `in the reader: ${seen}`);
  await shot(`${dark}${small}t6 read`); await k.press('Escape'); await p.waitForSelector('.read', { state: 'detached' });
});
await step('copied lines keep who says them', async () => {
  await put('/Mira: Who is there?', '/Noor: Only me.', 'Rain.'); await be('MIRA: Who is there? | NOOR: Only me. | Rain.', 'written'); await empty();
  await p.click('.tiptap .speech:has-text("Who is there?") p'); await k.press('Home'); await k.press('Shift+End'); await k.press('Control+c'); const one = await clip(); must(one.text === 'MIRA: Who is there?' && one.html.includes('<b>MIRA: </b>'), `other programs get ${JSON.stringify(one)}`);
  await p.click('.tiptap p:has-text("Rain.")'); await k.press('End'); await k.press('Control+v'); await be('MIRA: Who is there? | NOOR: Only me. | Rain. | MIRA: Who is there?', 'after words');
  await p.click('.tiptap .speech:has-text("Who is there?") p'); await k.press('Home'); await k.press('Shift+ArrowDown'); await k.press('Shift+End'); await k.press('Control+c'); must((await clip()).text === 'MIRA: Who is there?\n\nNOOR: Only me.', 'two lines as text');
  await p.click('.tiptap .speech:has-text("Only me.") p'); await k.press('End'); await p.waitForTimeout(600); await k.press('Control+v'); await be('MIRA: Who is there? | NOOR: Only me. | MIRA: Who is there? | NOOR: Only me. | Rain. | MIRA: Who is there?', 'after the line of somebody else');
  await k.press('Control+z'); await be('MIRA: Who is there? | NOOR: Only me. | Rain. | MIRA: Who is there?', 'one step back');
  await p.click('.tiptap .speech:has-text("Who is there?") p'); await k.press('Home'); await k.press('Control+Shift+ArrowRight'); await k.press('Control+c'); const some = await clip(); must(some.text.trim() === 'Who' && !some.html.includes('MIRA:'), `a word goes with a name: ${JSON.stringify(some)}`);
});
await step('the right button on who speaks', async () => { const { menu } = menus(p, app); const l = await menu('NOOR', { root: '.page .speaker' }); must(l.includes('Add definition…') || l.some((x) => /definition/i.test(x)), l.join()); });
await step('from the reader into a page', async () => {
  await p.click('.read-it'); await p.click('.read >> text=The whole story'); for (let i = 0; i < 6 && !(await p.$('.say-it .speech')); i++) { await k.press('ArrowRight'); await p.waitForTimeout(500); }
  const [from, to] = await p.$$eval('.say-it .speech', (l) => { const b = l[0].querySelector('b').getBoundingClientRect(), z = document.createRange(); z.selectNodeContents(l[1].querySelector('p')); const r = z.getBoundingClientRect(); return [[b.left + 1, b.top + b.height / 2], [r.right + 4, r.bottom - 6]]; });
  await p.mouse.move(...from); await p.mouse.down(); await p.mouse.move(...to, { steps: 8 }); await p.mouse.up(); await empty(); await k.press('Control+c'); const c = await clip(); must(c.text.includes('MIRA') && c.html.includes('data-who'), `copied from the reader: ${JSON.stringify(c).slice(0, 900)}`); await k.press('Escape'); await p.waitForSelector('.read', { state: 'detached' });
  await scene(); await p.click('.page .tiptap'); await k.press('Control+v'); await be('MIRA: Who is there? | NOOR: Only me.', 'from the reader'); await shot(`${dark}${small}t2 pasted`);
});
await step('nothing covers a button or a text', async () => { if (a.crowds.size) throw new Error([...a.crowds].join('\n')); });
await step('no error in the window', async () => { if (a.errors.length) throw new Error(a.errors.join('\n')); });
await a.quit(); end();
