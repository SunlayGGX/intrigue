import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as Y from 'yjs';
import { castAt, isThere, later, moveFor, placesOf } from '../src/core/cast.ts';
import { layout, pathFor, structure } from '../src/core/flow.ts';
import { mergeApart, mergeText, readBody, settle, writeBody, type Json } from '../src/core/merge.ts';
import { around, bodyOf, chapterNumber, chaptersOf, conflictsOf, contextOf, createStory, insert, isLive, linkTo, newScene, ordAt, patch, readAll, scenesOf, sectionsOf, type Move, type Scene } from '../src/core/model.ts';
import { mediaIn } from '../src/main/media.ts';
import { called, finder } from '../src/core/names.ts';
import { SAYS, schema } from '../src/core/schema.ts';
import { search } from '../src/core/search.ts';
import { fold, plainText, screens, speakers } from '../src/core/text.ts';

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
