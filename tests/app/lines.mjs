// Typos next to names, explanatory side notes on every line of the story, and the identity of a character. Needs the internet once, for the dictionaries. Usage: node tests/app/lines.mjs [dark] [small]
import { open, step, end, val, menus } from './open.mjs';

const small = process.argv.includes('small'), dark = process.argv.includes('dark'), tag = (small ? 'small ' : '') + (dark ? 'dark ' : '');
const a = await open({ role: 'client' }), { page: p, app } = a, { menu, choose } = menus(p, app), shot = (n) => a.shot(`${tag}${n}`), must = (ok, why) => { if (!ok) throw new Error(why); };
const typos = (root = '.page') => p.$$eval(`${root} .typo`, (l) => l.map((e) => e.textContent).join()), same = async (read, want) => { let got; for (let i = 0; i < 60; i++) { if ((got = String(await read())) === want) return; await p.waitForTimeout(100); } throw new Error(`“${got}” is not “${want}”`); };
const openPage = async (name) => { await p.click(`[aria-label="Open the page of ${name}"]`, { force: true }); await same(() => p.$eval('.page .title', (e) => e.textContent), name); };
const top = async () => { await p.click('.page .tiptap p >> nth=0'); await p.waitForTimeout(250); await p.keyboard.press('Control+Home'); }; // ProseMirror undoes a jump to the start in the 200 ms after a focus
const scene = async (name) => { await p.click(`.outline-list .row.scene:has-text("${name}")`); await same(() => p.$eval('.page .title', (e) => e.textContent), name); };

await step('the example', async () => {
  await app.evaluate(({ BrowserWindow }, size) => { const w = BrowserWindow.getAllWindows()[0]; w.unmaximize(); w.setContentSize(...size); }, small ? [980, 620] : [1600, 960]);
  await p.fill('.welcome input', 'Ana'); if (dark) await p.click('button:has-text("Dark")'); await p.click('text=Open an example'); await p.waitForSelector('.card', { timeout: 60e3 }); await p.click('.views >> text=Page'); await scene('Morning shift'); must(!(await typos()), `the example has typos: ${await typos()}`);
});
await step('typos are marked, but not the word being written', async () => {
  await top(); await p.keyboard.type('Zorblat saw many wrods whith Kwizzik'); await p.waitForSelector('.page .typo', { timeout: 60e3 }); await same(typos, 'Zorblat,wrods,whith'); await p.keyboard.type('. '); await same(typos, 'Zorblat,wrods,whith,Kwizzik'); await shot('t1 typos');
});
await step('a new name and a pseudonym lose their mark, and nothing else does', async () => {
  await p.click('.shelf [aria-label="Add a character"]', { force: true }); must(await p.$eval('.entry.open .quote', (e) => { const t = document.createElement('div'); t.textContent = e.dataset.hint; t.style.cssText = `font:${getComputedStyle(e).font};width:${e.clientWidth}px;position:absolute`; document.body.append(t); const h = t.offsetHeight; t.remove(); return e.offsetHeight >= h - 1; }), 'the hint of a quote runs out of its box'); await p.keyboard.type('Zorblat'); await same(typos, 'wrods,whith,Kwizzik'); await p.fill('.entry.open [aria-label="Add another name"]', 'Kwizzik'); await p.keyboard.press('Enter'); await same(typos, 'wrods,whith'); must((await p.$$('.page .tiptap .named:text-is("Zorblat"), .page .tiptap .named:text-is("Kwizzik")')).length === 2, 'not found as names'); await shot('t2 names');
  await top(); await p.keyboard.type('Kwizzik and Vrumpf, '); await same(typos, 'Vrumpf,wrods,whith');
});
await step('the page of a name does not mark that name, in any box', async () => { await openPage('Zorblat'); await p.fill('.page .hook', 'Zorblat is a tehn man. '); await same(typos, 'tehn'); await p.fill('.page .quote', 'Zorblat never tehn sleeps.'); await same(typos, 'tehn,tehn'); });
await step('French too, with its apostrophes', async () => { await scene('Morning shift'); await p.fill('.page .hook', 'Elle s’assoit à l’école aujourd’hui et mangge une pomme. '); await same(() => typos('.page .hook'), 'mangge'); });
await step('the menu corrects a typo, or learns the word', async () => {
  const l = await menu('wrods'); must(l.includes('words') && l.includes('Add “wrods” to the dictionary'), String(l)); must(l.indexOf('words') < l.indexOf('Definition'), 'the corrections are not first'); await choose('words'); await same(() => typos('.page .tiptap'), 'Vrumpf,whith'); must((await val(p, '.page .tiptap')).includes('saw many words whith'), 'not corrected');
  await menu('Vrumpf'); await choose('Add “Vrumpf”'); await same(() => typos('.page .tiptap'), 'whith'); await menu('mangge', { root: '.page .hook' }); await choose('mange'); await same(() => val(p, '.page .hook'), 'Elle s’assoit à l’école aujourd’hui et mange une pomme. '); await p.keyboard.press('Control+z');
});
/** Explains a word of a line, with the menu; the line must show it, and the note must be there. */
const why = async (words, root, text, more) => {
  const l = await menu(words, { root, ...more }); for (const x of ['Definition', 'What does it mean?', 'Add definition…', 'Add explanatory side note…']) must(l.includes(x) || (more?.select && /^(Defi|Add def)/.test(x)), `${x} is missing on ${root}: ${l}`);
  await choose('Add explanatory'); await p.waitForSelector('.write blockquote'); must((await p.innerText('.write blockquote')) === words, `${await p.innerText('.write blockquote')} instead of ${words}`); await p.fill('.write .field', text); await p.click('.write >> text="Add"'); await p.waitForSelector('.write', { state: 'detached' });
};
const notes = async (n) => { await p.click('.side .tabs >> text=Notes'); await same(() => p.$$eval('.note.why', (l) => l.length), String(n)); };
await step('a side note on every line of a character', async () => {
  await openPage('Noor'); if (!(await p.$('.side'))) await p.click('[aria-label="Details"]');
  await why('Oils', '.page .hook', 'Nobody pays for it.'); await same(() => p.$eval('.page .hook .explained', (e) => e.textContent), 'Oils'); await why('Nobody today', '.page .quote', 'Ten years of the same joke.', { select: true }); await why('Keeper', '.page .facts .tag >> nth=0'.split(' >>')[0], 'Her father had the title.'); await why('Looks', '.page .part header', 'For the concept artists.'); await why('scarf', '.page .part .tiptap', 'Her mother knitted it.'); await why('34', '.page .trait .known', 'She was 24 when the line closed.');
  await notes(6); await shot('t3 notes of a character'); await p.click('.page .hook .explained'); await p.waitForSelector('.note.why.on'); must((await val(p, '.note.why.on .field')) === 'Nobody pays for it.', 'the wrong note');
  await p.click('.page .hook'); await p.keyboard.press('Home'); await p.keyboard.type('Every day. '); await same(() => p.$eval('.page .hook .explained', (e) => e.textContent), 'Oils'); await p.keyboard.press('Control+z'); await p.waitForTimeout(100);
});
await step('the same word twice: the note is on the one that was clicked', async () => { await p.fill('.page .quote', 'No, no means no.'); await why('no means', '.page .quote', 'She learned it from the voice.', { select: true }); await same(() => p.$eval('.page .quote', (e) => { const x = [...e.querySelectorAll('.explained')].find((y) => y.textContent.startsWith('no')), r = document.createRange(); r.setStart(e, 0); r.setEndBefore(x); return r.toString().length; }), '4'); });
await step('and of a location', async () => {
  await openPage('Lower station'); await why('clouds', '.page .hook', 'The only one left.').catch(async (e) => { throw new Error(`${e.message}, in “${await val(p, '.page .hook')}”`); });
  const first = await p.$eval('.page .has .field', (e) => e.textContent.trim().split(' ')[0]); await why(first, '.page .has .field', 'The team asked for it.'); await why('Safe', '.page .facts .tag', 'Nothing hurts the player here.'); await notes(3); await shot('t4 notes of a location');
});
await step('titles, choices and the team notes of a scene too', async () => { await scene('Pylon nine'); await why('Pylon', '.page .title', 'Counted from below.'); const word = await p.$eval('.page .choice .ask', (e) => /\p{L}{4,}/u.exec(e.textContent)[0]); await why(word, '.page .choice .ask', 'The first real choice.'); await notes(2); });
await step('identity: what is known, and nothing else', async () => {
  await openPage('Ilan'); must(!(await p.$('.page .trait')), 'a trait nobody wrote'); await p.click('.page [aria-label="Add to the identity"]'); await shot('t5 identity menu'); await p.click('.item >> text="Race"'); await p.keyboard.type('Human'); await p.click('.page [aria-label="Add to the identity"]'); await p.click('.item >> text="Age"'); await p.keyboard.type('61'); await p.click('.page [aria-label="Add to the identity"]'); await p.click('.item >> text="Something else"'); await p.keyboard.type('Shoes'); await p.keyboard.press('Enter'); await p.keyboard.type('Always polished');
  await same(() => p.$$eval('.page .trait', (l) => l.map((e) => e.innerText.replace(/\s+/g, ' ').trim()).join('|')), 'Age 61|Race Human|Shoes Always polished'); must(!(await p.$('.page .trait [aria-label^="Remove"]')), 'a known detail can be removed'); await p.click('.page [aria-label="Add to the identity"]'); must(!(await p.$('.item >> text="Age"')), 'twice the same'); await p.click('.item >> text="Eyes"'); await p.waitForTimeout(200); await shot('t6 identity'); await p.click('.page [aria-label="Remove Eyes"]'); await same(() => p.$$eval('.page .trait', (l) => l.length), '3');
});
await step('likes and dislikes, in their place', async () => { await p.click('.page .part-add >> text="Dislikes"'); await p.keyboard.type('Fog.'); await p.click('.page .part-add >> text="Likes"'); await p.keyboard.type('Plum jam.'); await p.click('.page .part-add >> text="Looks"'); await p.keyboard.type('Grey coat.'); await same(() => p.$$eval('.page .part header .field', (l) => l.map((e) => e.textContent).join()), 'Looks,Personality,Likes,Dislikes,Secrets'); await shot('t7 likes'); });
await step('the reader sees a small sign, and the note when asked', async () => {
  await p.click('.read-it'); await p.click('.modes button:has-text("whole story")'); await p.waitForSelector('.read header'); await p.keyboard.press('c'); await p.waitForSelector('.beside'); if (!(await p.$('.beside .entry.open:has-text("Noor")'))) await p.click('.beside .entry .name:has-text("Noor")'); await p.waitForSelector('.beside .sheet .why-at'); must(!(await p.$('.beside .why-note')), 'open without asking'); must((await p.innerText('.beside .traits')).includes('Dark brown'), 'no identity'); await shot('t8 reader');
  await p.click('.beside .hook .why-at'); await p.waitForSelector('.beside .hook .why-note:has-text("Nobody pays for it.")'); await p.click('.beside .explained-by .why-at'); await p.waitForSelector('.beside .explained-by .why-note:has-text("Her father had the title.")'); await p.$eval('.beside .explained-by', (e) => e.scrollIntoView({ block: 'center' })); await shot('t9 reader notes');
  await menu('Mechanic', { root: '.beside .hook' }); await choose('Add explanatory'); await p.fill('.write .field', 'By trade, not by choice.'); await p.click('.write >> text="Add"'); await p.waitForFunction(() => document.querySelectorAll('.beside .hook .why-at').length === 2); await p.keyboard.press('Escape');
});
await end(a);
