import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EditorState, TextSelection } from '@tiptap/pm/state';
import * as Y from 'yjs';
import { contextFor, detailsFor, languageOf, promptFor, readMistakes, readSum, secondReading } from '../src/core/assistant.ts';
import { castAt, isThere, later, moveFor, nextVoice, placesOf } from '../src/core/cast.ts';
import { layout, pathFor, structure } from '../src/core/flow.ts';
import { WHY_KEY, keysOf, keysProblem } from '../src/core/keys.ts';
import { asText, pasted, someWords, wholeLines } from '../src/core/lines.ts';
import { clock, partOf, readLink, seconds } from '../src/core/links.ts';
import { mergeApart, mergeText, readBody, settle, writeBody, type Json } from '../src/core/merge.ts';
import { around, bodyOf, chapterNumber, chaptersOf, commentsOn, conflictsOf, contextOf, createStory, insert, inspirationsOf, isLive, letterOf, linkTo, newScene, ordAt, partsOf, patch, readAll, scenesOf, sectionsOf, sheetsOf, whysOn, type Move, type Scene, type Sheet } from '../src/core/model.ts';
import { mediaIn } from '../src/main/media.ts';
import { called, finder, fullName } from '../src/core/names.ts';
import { SAYS, schema } from '../src/core/schema.ts';
import { search } from '../src/core/search.ts';
import { actsIn, anchor, fold, isBlank, locate, nthOf, plainText, screens, speakers, wordsOf } from '../src/core/text.ts';

const me = { name: 'Ana', color: '#000000' };
const p = (text: string): Json => ({ type: 'paragraph', attrs: { textAlign: null }, content: text ? [{ type: 'text', text }] : undefined });
const doc = (...l: string[]): Json => ({ type: 'doc', content: l.map(p) });
const copy = (d: Y.Doc) => { const c = new Y.Doc(); Y.applyUpdate(c, Y.encodeStateAsUpdate(d)); return c; };
const lines = (d: Y.Doc, id: string) => plainText(readBody(bodyOf(d, 'scenes', id))).trim().split('\n');

/** A story with a choice in `b`, two parallel scenes behind it, then a common one and two endings. */
function forked() {
  const d = new Y.Doc(), { story, scene: a } = createStory(d, 'T', 1, me), section = [...readAll(d).sections.keys()][0];
  const add = (title: string, ord: number, more: Partial<Scene> = {}) => insert(d, 'scenes', { ...newScene(story, section, ord, me), title, ...more });
  const b = add('b', 2, { ask: 'Spare the wolf?' }), yes = insert(d, 'options', { story, scene: b, label: 'Spare', effect: '', ord: 1 }), no = insert(d, 'options', { story, scene: b, label: 'Kill', effect: '', ord: 2 });
  const c1 = add('c1', 3, { onlyIf: [yes] }), c2 = add('c2', 4, { onlyIf: [no] }), side = add('side', 5, { need: 'optional' }), e = add('e', 6);
  const good = add('good', 7, { kind: 'ending', onlyIf: [yes] }), bad = add('bad', 8, { kind: 'ending', onlyIf: [no] });
  return { d, story, section, a, b, yes, no, c1, c2, side, e, good, bad, add };
}

test('the path follows the picks and stops at an ending', () => {
  const f = forked(), data = readAll(f.d), titles = (picks: string[], opt = true) => pathFor(data, f.story, new Set(picks), opt).map((s) => s.title);
  assert.deepEqual(titles([f.yes]), ['', 'b', 'c1', 'side', 'e', 'good']);
  assert.deepEqual(titles([f.no], false), ['', 'b', 'c2', 'e', 'bad']);
});

test('the map puts answers side by side and joins them again', () => {
  const f = forked(), { rows, edges } = layout(readAll(f.d), f.story), at = (id: string) => { const s = rows[0].spots.find((x) => x.scene.id === id)!; return [s.col, s.lane]; };
  assert.deepEqual([at(f.a), at(f.b), at(f.c1), at(f.c2), at(f.e)], [[0, 0], [1, 0], [2, 0], [2, 1], [3, 0]]);
  assert.deepEqual(at(f.side), [2, 2]);
  const way = edges.filter((e) => e.kind === 'thread').map((e) => `${e.from}>${e.to}`).sort();
  assert.deepEqual(way, [[f.a, f.b], [f.b, f.c1], [f.b, f.c2], [f.c1, f.e], [f.c2, f.e], [f.e, f.good], [f.e, f.bad]].map((x) => x.join('>')).sort());
  assert.equal(edges.find((e) => e.to === f.c1)!.option, f.yes);
  assert.deepEqual(edges.filter((e) => e.kind === 'echo').map((e) => e.to).sort(), [f.good, f.bad].sort());
});

test('an answer with no scene of its own goes straight on, and a removed option frees its scenes', () => {
  const f = forked(); patch(f.d, 'scenes', f.c2, { gone: 1 });
  let e = layout(readAll(f.d), f.story).edges.filter((x) => x.kind === 'thread' && x.to === f.e).map((x) => x.from).sort();
  assert.deepEqual(e, [f.b, f.c1].sort());
  patch(f.d, 'options', f.yes, { gone: 1 });
  e = layout(readAll(f.d), f.story).edges.filter((x) => x.kind === 'thread' && x.to === f.e).map((x) => x.from);
  assert.deepEqual(e, [f.c1]);
  assert.ok(pathFor(readAll(f.d), f.story, new Set([f.no])).some((s) => s.id === f.c1));
});

test('missing, misplaced tentpoles and holes are reported', () => {
  const f = forked(), poles = [...readAll(f.d).poles.values()].sort((a, b) => a.at - b.at);
  patch(f.d, 'scenes', f.e, { pole: poles[0].id }); patch(f.d, 'scenes', f.a, { pole: poles[1].id }); f.add('What happens here?', 9, { kind: 'gap' });
  const s = structure(readAll(f.d), f.story);
  assert.equal(s.gaps.filter((g) => g.pole).length, poles.length - 2);
  assert.ok(s.held[1].early); assert.ok(s.gaps.some((g) => g.text === 'What happens here?'));
});

test('text merge: other paragraphs, other words, then a real clash', () => {
  const base = doc('The old wolf sleeps.', 'Rain falls on the harbour.');
  const words = mergeText(base, doc('The old grey wolf sleeps.', 'Rain falls on the harbour.'), doc('The old wolf sleeps deeply.', 'Snow falls on the harbour.', 'New.'));
  assert.equal(words.clashes, 0); assert.deepEqual(plainText(words.doc).trim().split('\n'), ['The old grey wolf sleeps deeply.', 'Snow falls on the harbour.', 'New.']);
  const mine = doc('The old bear sleeps.', 'Rain falls on the harbour at night.'), theirs = doc('The old fox sleeps.', 'Rain falls on the harbour.');
  const a = mergeText(base, mine, theirs), b = mergeText(base, mine, theirs, 'mine');
  assert.equal(a.clashes, 1); assert.deepEqual(plainText(a.doc).trim().split('\n'), ['The old fox sleeps.', 'Rain falls on the harbour at night.']);
  assert.deepEqual(plainText(b.doc).trim().split('\n'), ['The old bear sleeps.', 'Rain falls on the harbour at night.']);
});

test('text merge keeps a new style on one side and new words on the other', () => {
  const base = doc('Title', 'Body'), mine: Json = { type: 'doc', content: [{ type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'Title' }] }, p('Body')] };
  const r = mergeText(base, mine, doc('Longer Title', 'Body'));
  assert.equal(r.clashes, 0); assert.equal(r.doc.content![0].type, 'heading'); assert.equal(plainText(r.doc), 'Longer Title\nBody\n');
});

test('two copies edited apart come back together, clashes are kept for a decision', () => {
  const f = forked(); writeBody(schema, bodyOf(f.d, 'scenes', f.a)!, doc('One two three.', 'Second.'));
  const base = copy(f.d), mine = copy(f.d), theirs = copy(f.d), a = [f.a, f.b, f.e];
  patch(mine, 'scenes', a[0], { title: 'Mine', hook: 'my hook' }); patch(theirs, 'scenes', a[0], { title: 'Theirs', heat: 5 });
  writeBody(schema, bodyOf(mine, 'scenes', a[0])!, doc('One 2 three.', 'Second, longer.')); writeBody(schema, bodyOf(theirs, 'scenes', a[0])!, doc('One II three.', 'Second.', 'Third.'));
  patch(mine, 'scenes', a[1], { gone: 5 }); patch(theirs, 'scenes', a[1], { hook: 'still needed' });
  patch(theirs, 'scenes', a[2], { gone: 6 }); const extra = insert(mine, 'scenes', { ...newScene(f.story, f.section, 20, me), title: 'offline scene' });
  assert.equal(mergeApart(schema, base, mine, theirs, 'Ana'), 3);
  Y.applyUpdate(theirs, Y.encodeStateAsUpdate(mine, Y.encodeStateVector(theirs)));
  const d = readAll(theirs), s = d.scenes.get(a[0])!;
  assert.deepEqual([s.title, s.hook, s.heat], ['Theirs', 'my hook', 5]);
  assert.deepEqual(lines(theirs, a[0]), ['One II three.', 'Second, longer.', 'Third.']);
  assert.ok(!d.scenes.get(a[1])!.gone, 'deleted on one side, edited on the other: kept'); assert.ok(d.scenes.get(a[2])!.gone, 'deleted and untouched: gone'); assert.ok(d.scenes.has(extra));
  const list = conflictsOf(d, f.story); assert.deepEqual(list.map((c) => c.field).sort(), ['body', 'gone', 'title']);
  writeBody(schema, bodyOf(theirs, 'scenes', a[0])!, doc('One II three.', 'Second, longer.', 'Third, after the merge.'));
  settle(schema, theirs, list.find((c) => c.field === 'body')!, 'mine'); settle(schema, theirs, list.find((c) => c.field === 'title')!, 'mine'); settle(schema, theirs, list.find((c) => c.field === 'gone')!, 'mine');
  assert.deepEqual(lines(theirs, a[0]), ['One 2 three.', 'Second, longer.', 'Third, after the merge.']);
  const e = readAll(theirs); assert.equal(e.scenes.get(a[0])!.title, 'Mine'); assert.ok(e.scenes.get(a[1])!.gone); assert.equal(conflictsOf(e, f.story).length, 0);
});

test('a section deleted while somebody writes in it stays', () => {
  const f = forked(), base = copy(f.d), mine = copy(f.d), theirs = copy(f.d);
  patch(theirs, 'sections', f.section, { gone: 1 }); insert(mine, 'scenes', { ...newScene(f.story, f.section, 30, me), title: 'new' });
  assert.equal(mergeApart(schema, base, mine, theirs, 'Ana'), 1); assert.equal(scenesOf(readAll(mine), f.story).at(-1)!.title, 'new');
});

/** Chapter 1 (from `forked`), then a second chapter with one section and one scene, and a section from before chapters. */
function chaptered() {
  const f = forked(), one = [...readAll(f.d).chapters.keys()][0], page = { story: f.story, hook: '' };
  const two = insert(f.d, 'chapters', { ...page, title: 'Two', ord: 2 }), late = insert(f.d, 'sections', { ...page, chapter: two, title: 'Late', ord: 0, tint: 0 }), old = insert(f.d, 'sections', { ...page, title: 'Old', ord: 9, tint: 0 });
  const last = insert(f.d, 'scenes', { ...newScene(f.story, late, 1, me), title: 'last' });
  return { ...f, one, two, late, old, last };
}

test('chapters give the order, and sections from before chapters come first', () => {
  const f = chaptered(); let d = readAll(f.d);
  assert.deepEqual(sectionsOf(d, f.story).map((s) => s.id), [f.old, f.section, f.late]); assert.equal(scenesOf(d, f.story).at(-1)!.id, f.last);
  assert.deepEqual([scenesOf(d, f.two), scenesOf(d, f.late)].map((l) => l.map((s) => s.id)), [[f.last], [f.last]]);
  assert.deepEqual(around(d, f.last).map((p) => p.id), [f.late, f.two, f.story]); assert.deepEqual(around(d, f.old).map((p) => p.id), [f.story]);
  patch(f.d, 'chapters', f.two, { ord: 0 }); d = readAll(f.d); assert.deepEqual(chaptersOf(d, f.story).map((c) => chapterNumber(d, c)), ['Chapter 1', 'Chapter 2']); assert.equal(scenesOf(d, f.story)[0].id, f.last);
});

test('a deleted chapter hides what is in it, everywhere', () => {
  const f = chaptered(); patch(f.d, 'chapters', f.two, { gone: 1 }); const d = readAll(f.d);
  assert.deepEqual(sectionsOf(d, f.story).map((s) => s.id), [f.old, f.section]); assert.ok(!isLive(d, f.last)); assert.ok(isLive(d, f.a));
  assert.ok(!scenesOf(d, f.story).some((s) => s.id === f.last)); assert.deepEqual(search(d, 'last', () => '', f.story), []);
});

test('a chapter deleted while somebody writes in one of its scenes stays', () => {
  const f = chaptered(), base = copy(f.d), mine = copy(f.d), theirs = copy(f.d);
  patch(theirs, 'chapters', f.two, { gone: 1 }); patch(theirs, 'chapters', f.one, { gone: 1 }); patch(mine, 'scenes', f.last, { hook: 'still writing' });
  assert.equal(mergeApart(schema, base, mine, theirs, 'Ana'), 1); const d = readAll(mine); assert.ok(isLive(d, f.last)); assert.ok(!isLive(d, f.a));
});

test('pictures in the text of a chapter are shared too', () => {
  const f = chaptered(), file = `${'a'.repeat(32)}.png`; writeBody(schema, bodyOf(f.d, 'chapters', f.two)!, { type: 'doc', content: [{ type: 'picture', attrs: { file, kind: 'image' } }] });
  assert.ok(mediaIn(f.d).has(file));
});

test('only a slash makes a line of dialogue', () => {
  assert.equal(SAYS.exec('/Mira: ')?.[1], 'Mira'); assert.equal(SAYS.exec('/Élodie (radio) : ')?.[1].trim(), 'Élodie (radio)');
  for (const t of ['MIRA: ', 'NOTE: ', 'Mira: ', '/: ', 'and/or: ']) assert.equal(SAYS.exec(t), null, t);
});

test('order numbers leave room, and are dealt again when there is none', () => {
  const rows = [{ id: 'a', ord: 1 }, { id: 'b', ord: 1 + 1e-9 }], set = (id: string, ord: number) => { rows.find((r) => r.id === id)!.ord = ord; };
  assert.equal(ordAt(rows, 0, set), 0); const n = ordAt(rows, 1, set); assert.ok(rows[0].ord < n && n < rows[1].ord);
});

test('search ignores accents, word order and deleted pages', () => {
  const f = forked(); patch(f.d, 'scenes', f.a, { title: 'La forêt', hook: 'Un loup' }); patch(f.d, 'scenes', f.b, { title: 'La foret morte', gone: 1 });
  const h = search(readAll(f.d), 'LOUP foret', () => '', f.story); assert.deepEqual(h.map((x) => x.id), [f.a]); assert.equal(h[0].line.slice(...h[0].marks[0]), 'loup');
  assert.equal(fold('Élan œuvre İ').length, 'Élan œuvre İ'.length);
});

test('a long text is cut into short screens, headings stay with their text', () => {
  const long = Array(50).fill('word').join(' '), s = screens({ type: 'doc', content: [p(long), { type: 'heading', content: [{ type: 'text', text: 'H' }] }, p(long), p(''), { type: 'picture', attrs: {} }, p('end')] });
  assert.deepEqual(s.map((x) => x.map((b) => b.type)), [['paragraph'], ['heading', 'paragraph'], ['picture'], ['paragraph']]);
});

test('what happened before the story comes first, without a number or sections', () => {
  const f = cast(), was = insert(f.d, 'chapters', { story: f.story, before: true, title: 'The fall', hook: '', ord: 0 }); f.say(was, f.noor, 'in'); f.say(was, f.ilan, 'last'); const d = readAll(f.d);
  assert.deepEqual(contextOf(d, f.story).map((c) => chapterNumber(d, c)), ['Before the story']); assert.deepEqual(chaptersOf(d, f.story).map((c) => chapterNumber(d, c)), ['Chapter 1', 'Chapter 2']);
  assert.deepEqual([was, f.old, f.a].map(f.at), ['Noor,Ilan', 'Noor', 'Noor'], 'who is in it is there when the story starts'); assert.ok(!structure(d, f.story).gaps.some((g) => g.text.includes('The fall')));
  assert.deepEqual(search(d, 'fall', () => '', f.story).map((h) => h.kind), ['context']);
});

/** Who is in each scene, as "a: Noor", with what the page depends on. */
function cast() {
  const f = chaptered(), sheet = (kind: 'character' | 'location', title: string, ord: number) => insert(f.d, 'sheets', { story: f.story, kind, title, hook: '', ord, tint: 0 });
  const noor = sheet('character', 'Noor', 1), ilan = sheet('character', 'Ilan', 2), dock = sheet('location', 'Dock', 3);
  const say = (page: string, who: string, to: Move | undefined) => patch(f.d, (['chapters', 'sections', 'scenes'] as const).find((t) => readAll(f.d)[t].has(page))!, page, { [linkTo(who)]: to });
  const at = (id: string) => castAt(readAll(f.d), id).map((x) => `${x.here ? '' : 'no '}${x.who.title}${x.when ? ` if ${x.when.map((o) => readAll(f.d).options.get(o)!.label).join('/') || '?'}` : ''}`).join();
  return { ...f, noor, ilan, dock, say, at };
}

test('characters stay from page to page until somebody says that they leave', () => {
  const f = cast(); f.say(f.one, f.noor, 'in'); f.say(f.b, f.ilan, 'in'); f.say(f.e, f.ilan, 'out');
  assert.deepEqual([f.one, f.section, f.a, f.b, f.side, f.e, f.two, f.last].map(f.at), ['Noor', 'Noor', 'Noor', 'Noor,Ilan', 'Noor,Ilan', 'Noor,no Ilan', 'Noor', 'Noor']); assert.equal(f.at(f.old), '', 'before the first chapter');
  f.say(f.e, f.ilan, undefined); f.say(f.b, f.ilan, 'last'); assert.deepEqual([f.b, f.e].map(f.at), ['Noor,Ilan', 'Noor'], 'only in one scene');
  f.say(f.one, f.noor, 'last'); assert.deepEqual([f.e, f.last].map(f.at), ['Noor', ''], 'leaves with the chapter');
});

test('who is there follows the answers of the player', () => {
  const f = cast(); f.say(f.c1, f.ilan, 'in');
  assert.deepEqual([f.b, f.c1, f.c2, f.e, f.good, f.bad].map(f.at), ['', 'Ilan', '', 'Ilan if Spare', 'Ilan', '']);
  f.say(f.c2, f.ilan, 'in'); assert.equal(f.at(f.e), 'Ilan', 'joins either way');
  f.say(f.c2, f.ilan, undefined); patch(f.d, 'scenes', f.c1, { cut: 'cut' }); assert.deepEqual([f.c1, f.e].map(f.at), ['Ilan', ''], 'a cut scene changes nothing after it');
  patch(f.d, 'scenes', f.c1, { cut: 'keep' }); f.say(f.good, f.noor, 'in'); assert.equal(f.at(f.bad), '', 'nothing goes on after an ending');
  // A second choice, behind the first one: it takes both.
  const x = f.add('x', 6.5, { onlyIf: [f.yes] }), far = insert(f.d, 'options', { story: f.story, scene: x, label: 'Far', effect: '', ord: 1 }); insert(f.d, 'options', { story: f.story, scene: x, label: 'Near', effect: '', ord: 2 });
  f.say(f.c1, f.ilan, undefined); f.say(f.add('y', 6.6, { onlyIf: [far] }), f.ilan, 'in'); assert.equal(f.at(f.add('z', 6.7)), 'Ilan if Far');
});

test('a page says only what changes, and locations stay where they are', () => {
  const f = cast(); f.say(f.one, f.noor, 'in'); const d = readAll(f.d);
  assert.deepEqual([moveFor(d, f.b, f.noor, 'in'), moveFor(d, f.b, f.noor, 'out'), moveFor(d, f.b, f.ilan, 'in'), moveFor(d, f.b, f.ilan, 'out'), moveFor(d, f.one, f.noor, 'out')], [undefined, 'out', 'in', undefined, undefined]);
  assert.deepEqual([moveFor(d, f.b, f.dock, 'in'), moveFor(d, f.b, f.dock, 'out')], ['in', undefined]);
  f.say(f.b, f.dock, 'in'); const e = readAll(f.d); assert.deepEqual([f.b, f.c1, f.section].map((id) => placesOf(e, id).length), [1, 0, 0]);
  assert.deepEqual(later(e, f.section).map((x) => [x.sheet.title, x.scene.id]), [['Dock', f.b]]); assert.ok(isThere(e, f.dock, f.b) && !isThere(e, f.dock, f.e) && isThere(e, f.noor, f.e));
  insert(f.d, 'items', { story: f.story, on: f.dock, label: 'Save point', detail: 'under the lamp', ord: 1 });
  assert.deepEqual(['dock', 'lamp save'].map((q) => search(readAll(f.d), q, () => '', f.story).map((h) => h.kind)), [['location'], ['location']]);
});

test('two people who add different characters to one scene apart do not clash', () => {
  const f = cast(), base = copy(f.d), mine = copy(f.d), theirs = copy(f.d);
  patch(mine, 'scenes', f.a, { [linkTo(f.noor)]: 'in' }); patch(theirs, 'scenes', f.a, { [linkTo(f.ilan)]: 'in' }); writeBody(schema, bodyOf(mine, 'sheets', f.noor)!, doc('A mechanic.'));
  assert.equal(mergeApart(schema, base, mine, theirs, 'Ana'), 0); assert.deepEqual(castAt(readAll(mine), f.a).map((x) => x.who.title), ['Noor', 'Ilan']);
});

test('a copied line of dialogue keeps who says it', () => {
  const say = (who: string, text?: string): Json => ({ type: 'speech', attrs: { who }, content: text ? [{ type: 'text', text }] : undefined }), of = (...content: Json[]) => schema.nodeFromJSON({ type: 'doc', content });
  const show = (n: ReturnType<typeof of>): string => n.content.content.map((c) => (c.type.name === 'variant' ? `{${show(c)}}` : `${c.attrs.who ? `${c.attrs.who}: ` : ''}${c.textContent}`)).join(' | ');
  const select = (d: ReturnType<typeof of>, from: number, to = from) => TextSelection.create(d, from, to);
  const copied = (d: ReturnType<typeof of>, from: number, to: number) => { const s = select(d, from, to), some = someWords(s); return { slice: some ? s.content() : wholeLines(s.content()), text: asText(s.content().content, !some) }; };
  const paste = (d: ReturnType<typeof of>, at: number, c: ReturnType<typeof copied>, to = at) => { const st = EditorState.create({ doc: d, selection: select(d, at, to) }), s = pasted(c.slice, st.selection), one = !s.openStart && !s.openEnd && s.content.childCount === 1; return show((one ? st.tr.replaceSelectionWith(s.content.firstChild!) : st.tr.replaceSelection(s)).doc); };
  const talk = of(say('MIRA', 'Who is there?'), say('NOOR', 'Me.'), p('End')), one = copied(talk, 1, 14), two = copied(talk, 1, 19), there = copied(talk, 8, 13);
  assert.deepEqual([one.text, two.text, there.text], ['MIRA: Who is there?', 'MIRA: Who is there?\n\nNOOR: Me.', 'there']); assert.equal(copied(talk, 1, 13).text, 'MIRA: Who is there', 'without its last sign it is still the line');
  const empty = of(p('A'), p(''), p('B')), text = of(p('Abcd'), p('B')), line = of(say('ILAN', 'Abcd'), p('B'));
  assert.equal(paste(empty, 4, one), 'A | MIRA: Who is there? | B'); assert.equal(paste(empty, 4, two), 'A | MIRA: Who is there? | NOOR: Me. | B');
  assert.equal(paste(text, 5, one), 'Abcd | MIRA: Who is there? | B'); assert.equal(paste(text, 5, two), 'Abcd | MIRA: Who is there? | NOOR: Me. | B'); assert.equal(paste(text, 1, two), 'MIRA: Who is there? | NOOR: Me. | Abcd | B');
  assert.equal(paste(line, 5, one), 'ILAN: Abcd | MIRA: Who is there? | B', 'not in the mouth of somebody else'); assert.equal(paste(line, 5, two), 'ILAN: Abcd | MIRA: Who is there? | NOOR: Me. | B'); assert.equal(paste(line, 1, one, 5), 'MIRA: Who is there? | B');
  assert.equal(paste(line, 3, one), 'ILAN: AbWho is there?cd | B', 'inside a sentence: the words'); assert.equal(paste(line, 5, there), 'ILAN: Abcdthere | B');
  const passage = of({ type: 'variant', attrs: { when: ['x'] }, content: [say('MIRA', 'Hm.'), say('NOOR', 'Me.')] });
  assert.equal(paste(passage, 10, copied(passage, 2, 5)), '{MIRA: Hm. | NOOR: Me. | MIRA: Hm.}');
});
test('who speaks next: the characters of the scene, round and round', () => {
  const f = cast(), next = (page: string, ...spoken: string[]) => nextVoice(readAll(f.d), page, spoken); insert(f.d, 'sheets', { story: f.story, kind: 'character', title: 'Mira', hook: '', ord: 4, tint: 0 }); patch(f.d, 'sheets', f.ilan, { aka: ['Ghost'] });
  assert.deepEqual([next(f.a), next(f.a, 'RADIO'), next(f.a, 'NOOR', 'RADIO', 'NOOR')], ['', 'RADIO', 'RADIO'], 'nobody is there: the ones who already speak');
  f.say(f.a, f.noor, 'in'); f.say(f.a, f.ilan, 'in');
  assert.deepEqual([next(f.a), next(f.a, 'NOOR'), next(f.a, 'NOOR', 'ILAN'), next(f.a, 'GHOST'), next(f.a, 'RADIO')], ['NOOR', 'ILAN', 'NOOR', 'NOOR', 'NOOR'], 'Mira is not there');
  assert.equal(next(f.noor, 'ILAN'), 'MIRA', 'outside of the story it can be anybody');
});
test('stage directions: in brackets inside a line, and lines that nobody says', () => {
  const acts = (t: string) => actsIn(t).map((x) => t.slice(x.from, x.to));
  assert.deepEqual(acts('(whispers) Who is there? (lifts the lamp (slowly)) You (sits'), ['(whispers)', '(lifts the lamp (slowly))', '(sits']); assert.deepEqual(acts('Nothing :)'), []);
  const line = (attrs: object, text?: string): Json => ({ type: 'speech', attrs: { ...attrs }, content: text ? [{ type: 'text', text }] : undefined }), all: Json = { type: 'doc', content: [line({ who: 'NOOR' }, 'Hm.'), line({ who: '', act: true }, 'The lamp goes out.'), line({ who: 'ILAN' })] };
  assert.equal(plainText(all), 'NOOR: Hm.\nThe lamp goes out.\n\n'); assert.deepEqual(speakers(all), ['NOOR'], 'a line without words is not said'); assert.equal(screens(all)[0].length, 2);
  const f = chaptered(); writeBody(schema, bodyOf(f.d, 'scenes', f.a)!, all); assert.deepEqual(readBody(bodyOf(f.d, 'scenes', f.a)!).content![1].attrs, { who: '', act: true });
});
test('the names in the dialogue of a text', () => {
  const say = (who: string): Json => ({ type: 'speech', attrs: { who }, content: [{ type: 'text', text: 'Hm.' }] });
  assert.deepEqual(speakers({ type: 'doc', content: [say('NOOR'), p('x'), { type: 'variant', attrs: { when: [] }, content: [say('ILAN'), say('NOOR')] }] }), ['NOOR', 'ILAN']);
});

test('names in a text: pseudonyms, parts of a name, capitals, accents, and no guess between two people', () => {
  const f = chaptered(), sheet = (kind: 'character' | 'location', title: string, ord: number, aka?: string[]) => insert(f.d, 'sheets', { story: f.story, kind, title, hook: '', ord, tint: 0, aka });
  const mira = sheet('character', 'Captain Mira Valen', 1, ['Ghost', "L'Ombre", 'the red fox']), jose = sheet('character', 'José Valen (radio)', 2), hope = sheet('character', 'Hope', 3), old = sheet('character', 'Old Tom', 4), pier = sheet('location', 'Pier', 5), low = sheet('location', 'Lower pier', 6);
  const d = readAll(f.d), find = finder(d, f.story), in_ = (t: string) => find(t).map((x) => [t.slice(x.from, x.to), x.sheet]);
  assert.deepEqual(in_('Mira, or Ghost, waits. L’Ombre? The Red Fox!'), [['Mira', mira], ['Ghost', mira], ['L’Ombre', mira], ['The Red Fox', mira]]);
  assert.deepEqual(in_('JOSE meets José’s friend, and Valen.'), [['JOSE', jose], ['José', jose]], 'two people are called Valen');
  assert.deepEqual(in_('They hope that Hope comes. A ghost, a miracle, Miranda.'), [['Hope', hope]]);
  assert.deepEqual(in_('Old boats at the lower pier, and Tom on a pier.'), [['lower pier', low], ['Tom', old], ['pier', pier]]);
  assert.deepEqual(finder(d, f.story, mira)('Mira and Hope').map((x) => x.sheet), [hope], 'a page does not point at itself');
  assert.equal(called(d, f.story, 'character', 'GHOST'), mira); assert.equal(called(d, f.story, 'character', 'Mirage'), undefined);
  assert.equal(search(d, 'ghost', () => '', f.story)[0].id, mira);
  insert(f.d, 'items', { story: f.story, on: f.a, label: 'Row a boat', detail: '', ord: 1, tutorial: true }); assert.deepEqual(search(readAll(f.d), 'tutorial', () => '', f.story).map((x) => x.id), [f.a], 'every scene with a tutorial');
  assert.deepEqual(finder(readAll(new Y.Doc()), 'x')('Anything'), []);
});
test('the middle and the last name of a character, from the identity', () => {
  const d = new Y.Doc(), { story } = createStory(d, 'S', 1, me), who = (title: string, ...known: [string, string][]) => { const id = insert(d, 'sheets', { story, kind: 'character', title, hook: '', ord: 1, tint: 0 }); known.forEach(([label, detail], ord) => insert(d, 'items', { story, on: id, label, detail, ord })); return id; };
  const noor = who('Noor', ['Middle name', 'Rose'], ['Last name', 'Haddad']), sami = who('Sami', ['Last name', 'Costa']), lea = who('Léa Costa', ['Last name', 'Costa'], ['Middle name', 'Ana']), max = who('Max', ['Last name', 'de la Cruz']), kim = who('Kim', ['Age', '9']);
  const all = readAll(d), find = finder(all, story), in_ = (t: string) => find(t).map((x) => [t.slice(x.from, x.to), x.sheet]), forms = (id: string) => fullName(all, all.sheets.get(id)!).forms;
  assert.deepEqual([noor, lea, max, kim].map(forms), [['Noor Rose Haddad', 'Noor Haddad'], ['Léa Ana Costa', 'Léa Costa'], ['Max de la Cruz'], []]);
  assert.deepEqual(in_('Noor Rose Haddad, Noor Haddad, Haddad, a rose, Rose.'), [['Noor Rose Haddad', noor], ['Noor Haddad', noor], ['Haddad', noor]], 'a middle name alone is nobody');
  assert.deepEqual(in_('Costa? Sami Costa and Lea Costa. De la Cruz.'), [['Sami Costa', sami], ['Lea Costa', lea], ['De la Cruz', max]], 'two people are called Costa');
  assert.equal(called(all, story, 'character', 'HADDAD'), noor); assert.equal(search(all, 'noor haddad', () => '', story)[0].id, noor);
});
test('words of the glossary are found in every form, whatever their capitals', () => {
  const d = new Y.Doc(), { story } = createStory(d, 'S', 1, me), term = insert(d, 'sheets', { story, kind: 'term', title: 'Stormcaller', hook: 'Sings to the weather', aka: ['stormcallers', 'the singers'], ord: 1, tint: 0 });
  const find = finder(readAll(d), story), found = (t: string) => find(t).map((x) => t.slice(x.from, x.to));
  assert.deepEqual(found('Two STORMCALLERS met a stormcaller near the singers.'), ['STORMCALLERS', 'stormcaller', 'the singers']);
  assert.equal(called(readAll(d), story, 'term', 'Stormcallers'), term); assert.deepEqual(found('a stormcalling'), []);
});
test('the language of a line is told by its small words', () => {
  for (const [t, l] of [['The captain is late.', 'English'], ['Le capitaine est en retard.', 'French'], ["J'sais pas, moi.", 'French'], ["I don't know.", 'English'], ['levier', 'English'], ['Room for one more?', 'English'], ["Y a personne là-haut.", 'French']] as const) assert.equal(languageOf(t), l, t);
});
test('the answers of the checker are placed in the text, and nonsense is left out', () => {
  const say = (...l: [string, string][]) => JSON.stringify({ mistakes: l.map(([quote, fix]) => ({ quote, fix, kind: 'grammar', why: 'x' })) }), cut = (t: string, a: string, names?: Parameters<typeof readMistakes>[2]) => readMistakes(t, a, names).map((m) => [t.slice(m.from, m.to), m.fix, m.from]);
  assert.deepEqual(cut('The bridge is to weak.', say(['to weak', 'too weak'])), [['to', 'too', 14]], 'only the words that change');
  assert.deepEqual(cut('He go. He go.', say(['go', 'goes'], ['go', 'goes'], ['go', 'goes'])), [['go', 'goes', 3], ['go', 'goes', 10]], 'the same words twice');
  assert.deepEqual(cut('Mira c’est perdue.', say(["c'est", "s'est"])), [['c’est', 's’est', 5]], 'the apostrophe of the text stays');
  assert.deepEqual(cut('The ingots go.', say(['go', 'goes'])), [['go', 'goes', 11]], 'never inside a word');
  assert.deepEqual(cut('Zorblat are here.', say(['Zorblat', 'Robert'], ['Zorblat are', 'Zorblat is'], ['missing', 'x'], ['here', 'here']), [{ from: 0, to: 7, sheet: 'z' }]), [['are', 'is', 8]], 'names stay, absent and equal words are nothing');
  for (const [t, a, b] of [['They meet at the end of the first week.', 'at the end of the first week', 'in the first week'], ['At dawn on the last day, she left.', 'At dawn on the last day', 'On the last day'], ['Il revient au matin du dernier jour.', 'au matin du dernier jour', 'le dernier jour'], ['An old wooden door creaks.', 'old wooden door', 'wooden door'], ['She left. Nobody saw it.', 'Nobody', '']]) assert.deepEqual(cut(t, say([a, b])), [], `“${b}” does not say “${a}”`);
  for (const [t, a, b] of [['The the door opens.', 'The the', 'The'], ['They play foot ball.', 'foot ball', 'football'], ['She is more taller now.', 'more taller', 'taller'], ['He did went home.', 'did went', 'went'], ['Il a était parti.', 'a était', 'était'], ['He would of told her.', 'would of', 'would have'], ['It is thier boat.', 'thier', 'their'], ['She goed.', 'goed', 'went'], ['Il es nest pas venu.', 'es nest', "n'est"]]) assert.equal(cut(t, say([a, b])).length, 1, `“${a}” to “${b}” is a correction`);
  assert.deepEqual(cut('A b.', 'not json'), []); assert.deepEqual(cut('A b.', '{"mistakes":[{"quote":3},null]}'.replace(',null', '')), []);
});
test('an explanation is tied to its words, through formats and over several paragraphs', () => {
  const bold = { type: 'paragraph', content: [{ type: 'text', text: 'She looks ' }, { type: 'text', text: 'at the lever', marks: [{ type: 'bold' }] }, { type: 'text', text: ' again.' }] }, text: Json = { type: 'doc', content: [p('Yes.'), bold, p('Yes.')] }, at = (block: string, a: number, nth = 0) => ({ block, nth, at: a });
  const told = (j: Json | null) => { const out: string[] = [], visit = (n: Json) => { if (n.text && (n.marks as { type: string }[] | undefined)?.some((m) => m.type === 'remark')) out.push(n.text); n.content?.forEach(visit); }; visit(j!); return out; };
  const one = anchor(text, 'w', at('She looks at the lever again.', 4), at('She looks at the lever again.', 16)); assert.deepEqual(told(one), ['looks ', 'at the']); assert.equal(plainText(one!), plainText(text)); schema.nodeFromJSON(one).check();
  assert.deepEqual(told(anchor(text, 'w', at('She looks at the lever again.', 23), at('Yes.', 3, 1))), ['again.', 'Yes']);
  assert.equal(anchor(text, 'w', at('gone', 0), at('gone', 2)), null); assert.equal(anchor(text, 'w', at('Yes.', 0, 1), at('She looks at the lever again.', 5)), null);
});
test('the model hears what is around a passage, the glossary and the notes of the writers, and not what was cut', () => {
  const d = new Y.Doc(), { story, scene } = createStory(d, 'The line', 1, me), section = [...readAll(d).sections.keys()][0], add = (title: string, ord: number, more: Partial<Scene> = {}) => insert(d, 'scenes', { ...newScene(story, section, ord, me), title, ...more });
  patch(d, 'scenes', scene, { title: 'Morning' }); const radio = add('Radio', 2), cut = add('Old idea', 3, { cut: 'cut' }); add('Summit', 4, { hook: 'She arrives' });
  for (const [id, t] of [[scene, 'Noor oils the wheel.'], [radio, 'A voice calls.'], [cut, 'Forget this.']]) writeBody(schema, bodyOf(d, 'scenes', id)!, doc(t));
  insert(d, 'sheets', { story, kind: 'term', title: 'Pylon', hook: 'A steel tower', aka: ['pylons'], ord: 1, tint: 0 }); const noor = insert(d, 'sheets', { story, kind: 'character', title: 'Noor', hook: 'Mechanic', aka: ['Number one'], ord: 1, tint: 0 }); patch(d, 'scenes', radio, { [linkTo(noor)]: 'in' } as Partial<Scene>);
  insert(d, 'comments', { why: true, story, on: radio, by: 'Ana', color: '', at: 1, text: 'It is her mother.', quote: 'A voice' }); insert(d, 'comments', { story, on: radio, by: 'Bo', color: '', at: 2, text: 'Too long?' });
  const all = readAll(d), said = contextFor(all, radio, (id) => { const f = bodyOf(d, 'scenes', id); return f ? plainText(readBody(f)) : ''; });
  for (const x of ['Pylon (also called pylons): A steel tower', 'Noor (also called Number one): Mechanic', 'It is her mother.', 'A voice calls.', 'Noor oils the wheel.', 'Who is there: Noor', '(THE PASSAGE IS IN THIS SCENE) Radio', 'Summit: She arrives']) assert.ok(said.includes(x), `${x} is missing in\n${said}`);
  for (const x of ['Old idea', 'Forget this', 'Too long?']) assert.ok(!said.includes(x), x);
  assert.equal(commentsOn(all, radio).length, 1); assert.equal(whysOn(all, radio).length, 1); assert.equal(search(all, 'mother', () => '', story)[0].kind, 'why');
});
test('a title of several words points at its character, one that others can have does not', () => {
  const d = new Y.Doc(), { story } = createStory(d, 'S', 1, me), noor = insert(d, 'sheets', { story, kind: 'character', title: 'Noor', hook: '', titles: ['Captain', 'Keeper of the line'], quote: 'Come on, number four.', ord: 1, tint: 0 }), all = readAll(d);
  assert.deepEqual(finder(all, story)('The Captain met the keeper of the line.').map((x) => [x.from, x.sheet]), [[20, noor]]); assert.equal(search(all, 'number four', () => '', story)[0].id, noor);
});
test('the subjects of a character: searched, told to the model, their pictures shared, and merged when written apart', () => {
  const base = new Y.Doc(), { story, scene } = createStory(base, 'S', 1, me), noor = insert(base, 'sheets', { story, kind: 'character', title: 'Noor', hook: '', ord: 1, tint: 0 }), part = (d: Y.Doc, title: string, ord: number, text?: Json) => { const id = insert(d, 'parts', { story, on: noor, title, ord }); if (text) writeBody(schema, bodyOf(d, 'parts', id)!, text); return id; };
  const file = `${'a'.repeat(32)}.png`, looks = part(base, 'Looks', 1, { type: 'doc', content: [p('A red scarf.'), { type: 'picture', attrs: { file, kind: 'image', text: '' } }] }), habits = part(base, 'Habits', 4); patch(base, 'scenes', scene, { [linkTo(noor)]: 'in' } as Partial<Scene>);
  const text = (d: Y.Doc) => (id: string) => { const t = readAll(d).parts.has(id) ? 'parts' : 'sheets', f = bodyOf(d, t, id); return f ? plainText(readBody(f)) : ''; }, all = readAll(base);
  assert.deepEqual(partsOf(all, noor).map((x) => x.id), [looks, habits]); assert.equal(search(all, 'red scarf', text(base), story)[0].id, noor); assert.ok(contextFor(all, scene, text(base)).includes('Looks: A red scarf.')); assert.ok(!contextFor(all, scene, text(base)).includes('Habits')); assert.ok(mediaIn(base).has(file));
  assert.ok(isBlank(readBody(bodyOf(base, 'parts', habits)))); assert.ok(!isBlank({ type: 'doc', content: [{ type: 'picture', attrs: { file, kind: 'image', text: '' } }] }));
  const copy = () => { const d = new Y.Doc(); Y.applyUpdate(d, Y.encodeStateAsUpdate(base)); return d; }, mine = copy(), theirs = copy();
  patch(mine, 'parts', habits, { gone: 1 }); writeBody(schema, bodyOf(theirs, 'parts', habits)!, doc('Hums.')); part(mine, 'Voice', 2, doc('Low.')); part(theirs, 'Voice', 2, doc('Short.'));
  assert.equal(mergeApart(schema, base, mine, theirs, 'Ana'), 1, 'somebody removed what the other one filled in'); assert.deepEqual(partsOf(readAll(mine), noor).map((x) => text(mine)(x.id).trim()).sort(), ['A red scarf.', 'Hums.', 'Low.', 'Short.']);
});

test('the words of a line, for a dictionary and for a side note', () => {
  assert.deepEqual(wordsOf('L’école d\'Ana, isn’t it? See www.x.org/abc or a@b.com, Mira’s 3rd café: a-b').map((w) => w.word), ['école', 'Ana', "isn't", 'it', 'See', 'or', 'Mira', 'café']);
  const line = 'No, no means\nno.'; assert.deepEqual(locate(line, 'no', 0), [4, 6]); assert.deepEqual(locate(line, 'no', 1), [13, 15]); assert.deepEqual(locate(line, 'no', 9), [13, 15]); assert.deepEqual(locate(line, 'means no', 0), [7, 15]); assert.equal(locate(line, 'yes'), null); assert.equal(locate(line, ' '), null);
  assert.equal(nthOf(line, 'no', 'No, '), 0); assert.equal(nthOf(line, 'no', 'No, no means'), 1);
});

test('the keys of a shortcut: read, and refused if they type something or are in use', () => {
  const keys = (key: string, mods = '', code = '') => keysOf({ key, code, ctrlKey: mods.includes('c'), altKey: mods.includes('a'), shiftKey: mods.includes('s'), metaKey: false });
  assert.deepEqual([keys('e', 'c'), keys('E', 'c'), keys('M', 'cs'), keys('&', 'cs', 'Digit7'), keys('F4'), keys('Control', 'c')], [WHY_KEY, WHY_KEY, 'Ctrl+Shift+M', 'Ctrl+Shift+7', 'F4', '']);
  for (const k of [WHY_KEY, 'Ctrl+Shift+M', 'Alt+N', 'F4', 'Shift+F2', 'Ctrl+É', 'Ctrl++']) assert.equal(keysProblem(k), '', k);
  for (const k of ['E', 'Shift+E', '€', 'Ctrl+Enter', 'Ctrl+Dead', 'Ctrl+ ', 'Ctrl+S', 'Ctrl+Shift+7', 'Ctrl+1', 'F11', 'Alt+F4']) assert.notEqual(keysProblem(k), '', k);
});

test('the second reading: asks about grammar and wording only, and leaves out what is no mistake', () => {
  const text = 'He goed up the the old stairs tehn.', first = { mistakes: [{ quote: 'goed up', fix: 'went up', why: '', kind: 'grammar' }, { quote: 'old stairs', fix: 'ancient stairs', why: '', kind: 'vocabulary' }, { quote: 'tehn', fix: 'then', why: '', kind: 'spelling' }, { quote: 'nowhere', fix: 'x', why: '', kind: 'grammar' }] }, two = secondReading(text, JSON.stringify(first))!, asked = two.prompt.messages[1].content;
  assert.ok(asked.includes('1. The writer: He goed') && asked.includes('Corrected: He went up the the old stairs tehn.') && asked.includes('2. ') && !asked.includes('3. ')); assert.deepEqual(JSON.parse(two.keep('{"verdicts":[{"number":1,"why":"","mistake":true},{"number":2,"why":"","mistake":false},{"number":9,"why":"","mistake":false}]}')).mistakes.map((m: { fix: string }) => m.fix), ['went up', 'then', 'x']);
  assert.equal(two.keep('cut off'), JSON.stringify(first), 'no decision: everything stays'); assert.equal(secondReading(text, JSON.stringify({ mistakes: [first.mistakes[2]] })), null); assert.equal(secondReading(text, 'x'), null);
});

test('a link: what people paste, the videos in it, and the part to play', () => {
  const v = 'aqz-KE-bpKQ', same = `https://www.youtube.com/watch?v=${v}`; for (const s of [same, `youtube.com/watch?list=x&v=${v}`, `https://youtu.be/${v}?si=abc`, `https://m.youtube.com/shorts/${v}`, `https://www.youtube.com/live/${v}`, `https://www.youtube-nocookie.com/embed/${v}`]) assert.deepEqual([readLink(s)?.video, readLink(s)?.url], [v, same], s);
  assert.deepEqual([readLink(`https://youtu.be/${v}?t=1m20s`)?.from, readLink(`${same}&t=80`)?.from, readLink(`https://www.youtube.com/embed/${v}?start=5&end=9`)?.to], [80, 80, 9]);
  assert.deepEqual([readLink('example.com/boats/')?.url, readLink('example.com/boats/')?.short, readLink('https://vimeo.com/76979871')?.video, readLink('https://www.youtube.com/@Blender')?.video, readLink('localhost.example:8080/a')?.url], ['https://example.com/boats/', 'example.com/boats', undefined, undefined, 'https://localhost.example:8080/a']);
  for (const s of ['', 'boats', 'two boats.com', 'javascript:alert(1)', 'file:///C:/x.html', 'app://media/x.png', 'https://me:secret@example.com', 'data:text/html,x']) assert.equal(readLink(s), null, s);
  assert.deepEqual(['80', '1:20', '1:02:03', '90:00', '1m20s', '2h', ' 0:05 '].map(seconds), [80, 80, 3723, 5400, 80, 7200, 5]); for (const s of ['', 'x', '1:75', '-3', '1.5']) assert.equal(seconds(s), null, s); assert.deepEqual([5, 80, 3723].map(clock), ['0:05', '1:20', '1:02:03']);
  assert.deepEqual([partOf({}), partOf({ from: 9, to: 4 }), partOf({ from: 4, to: 9 })], [{ from: 0, to: 0 }, { from: 9, to: 0 }, { from: 4, to: 9 }]);
});

test('inspirations: in order on their page, found by the search, and their pictures travel', () => {
  const d = new Y.Doc(), { story } = createStory(d, 'S', 1, me), file = `${'a'.repeat(32)}.jpg`, put = (label: string, ord: number, more = {}) => insert(d, 'inspirations', { story, on: story, url: 'https://example.com/old-boats', label, ord, by: 'A', at: 1, ...more }); put('Fog over a lake', 2, { file }); put('', 1); const gone = put('Gone', 3, { file: `${'b'.repeat(32)}.jpg` }); patch(d, 'inspirations', gone, { gone: 1 });
  assert.deepEqual(inspirationsOf(readAll(d), story).map((x) => x.label), ['', 'Fog over a lake']); assert.deepEqual([...mediaIn(d)], [file]); for (const q of ['fog lake', 'old-boats']) assert.equal(search(readAll(d), q, () => '', story)[0]?.id, story, q);
});

test('the glossary goes from A to Z, under its letters, whatever the order of the words was', () => {
  const d = new Y.Doc(), { story } = createStory(d, 'S', 1, me), add = (kind: 'term' | 'character', l: string[]) => l.forEach((title, i) => insert(d, 'sheets', { story, kind, title, hook: '', ord: i, tint: 0 })); add('term', ['zone', 'Écluse', 'Pylon', '“Cabin”', 'œuf', '10 bells', '9 bells', 'eau', 'Pylon 2', 'Orage', '']); add('character', ['Noor', 'Ilan']);
  const all = readAll(d), words = sheetsOf(all, story, 'term').map((x) => x.title); assert.deepEqual(words, ['', '9 bells', '10 bells', '“Cabin”', 'eau', 'Écluse', 'œuf', 'Orage', 'Pylon', 'Pylon 2', 'zone']);
  assert.deepEqual(words.map(letterOf), ['', '#', '#', 'C', 'E', 'E', 'O', 'O', 'P', 'P', 'Z']); assert.equal(letterOf('Ключ'), 'К'); assert.deepEqual(sheetsOf(all, story, 'character').map((x) => x.title), ['Noor', 'Ilan'], 'only the glossary');
});

test('monsters go from A to Z, are found in every text under each of their names, and their rank is normal until somebody says otherwise', () => {
  const d = new Y.Doc(), { story, scene } = createStory(d, 'S', 1, me), add = (title: string, ord: number, more: Partial<Sheet> = {}) => insert(d, 'sheets', { story, kind: 'monster', title, hook: '', ord, tint: 0, ...more });
  const wolf = add('Wolf', 1, { aka: ['wolves'] }), eel = add('Fog eel', 2, { rank: 'boss', tags: ['Spirit'] }); insert(d, 'sheets', { story, kind: 'character', title: 'Wolf', hook: '', ord: 3, tint: 0 });
  const all = readAll(d), text = 'Two WOLVES and a fog eel. A wolf.', none = () => ''; assert.deepEqual(sheetsOf(all, story, 'monster').map((x) => x.id), [eel, wolf]);
  assert.deepEqual(finder(all, story)(text).map((x) => [text.slice(x.from, x.to), x.sheet]), [['WOLVES', wolf], ['fog eel', eel]], 'a character keeps a name that both have'); assert.equal(called(all, story, 'monster', 'Wolves'), wolf);
  assert.deepEqual(search(all, 'boss', none, story).map((h) => [h.kind, h.id]), [['monster', eel]]); assert.deepEqual(search(all, 'normal', none, story).map((h) => h.id), [wolf]);
  const told = contextFor(all, scene, none); assert.ok(told.includes('## Monsters') && told.includes('- Fog eel: BOSS. Spirit') && told.includes('- Wolf (also called wolves): Normal'), told);
});

test('a title and a line are asked from what is written on a page, never from its old title and line', () => {
  const d = new Y.Doc(), { story, scene } = createStory(d, 'S', 1, me), section = [...readAll(d).sections.keys()][0], add = (title: string, ord: number, more: Partial<Scene> = {}) => insert(d, 'scenes', { ...newScene(story, section, ord, me), title, ...more }), text = (id: string) => { const f = bodyOf(d, 'scenes', id); return f ? plainText(readBody(f)) : ''; };
  patch(d, 'scenes', scene, { title: 'Old title', hook: 'Old line', ask: 'Go up?' }); insert(d, 'options', { on: scene, label: 'Yes', effect: 'she leaves', ord: 1 } as never); const only = add('Summit', 2, { hook: 'She arrives' }), bare = add('Empty', 3), cut = add('Gone', 4, { cut: 'cut' }); writeBody(schema, bodyOf(d, 'scenes', scene)!, doc('Noor oils the wheel.')); writeBody(schema, bodyOf(d, 'scenes', cut)!, doc('Forget this.'));
  const all = readAll(d), own = detailsFor(all, scene, text), whole = detailsFor(all, section, text);
  assert.ok(own.includes('Noor oils the wheel.') && own.includes('The player decides: Go up?') && !own.includes('Old'), own); assert.equal(detailsFor(all, bare, text), ''); assert.equal(detailsFor(all, only, text), '', 'a line alone is no text'); assert.equal(detailsFor(all, 'nobody', text), '');
  assert.ok(whole.includes('## Old title\n') && whole.includes('Noor oils') && whole.includes('## Summit\nShe arrives') && !whole.includes('Forget') && !whole.includes('Empty'), whole); assert.equal(detailsFor(all, story, text), whole);
  assert.deepEqual(readSum('{"title":" “The wheel.” ","line":"Noor oils\\nthe wheel."}'), { title: 'The wheel', hook: 'Noor oils the wheel.' }); assert.deepEqual(readSum('{"title":"Wait...","line":3}'), { title: 'Wait...', hook: '' }); assert.deepEqual(readSum('{"title":"The'), { title: '', hook: '' }); assert.deepEqual(readSum('null'), { title: '', hook: '' });
  assert.ok(promptFor('sum', { kind: 'scene', text: 'Elle a pris la clé et elle est partie.' }).messages[0].content.includes('Write both in French')); assert.ok(promptFor('sum', { kind: 'toString', text: 'x' }).messages[0].content.includes('You get a page.'));
});
