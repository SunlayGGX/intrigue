// Marks mistakes, on screen only, for this person only: typos that no dictionary has, and the spelling, grammar and vocabulary that the model of the server finds.
import { Extension, type Editor } from '@tiptap/core';
import type { Node } from '@tiptap/pm/model';
import { Plugin, PluginKey, type EditorState } from '@tiptap/pm/state';
import { Decoration, DecorationSet, type EditorView } from '@tiptap/pm/view';
import { Check, X } from 'lucide-react';
import { readMistakes, type Mistake } from '../core/assistant.ts';
import { newId } from '../core/model.ts';
import type { finder } from '../core/names.ts';
import { countWords, wordsOf as spelledIn } from '../core/text.ts';
import { Item } from './bits.tsx';
import { NAMES, inName } from './Names.tsx';
import { Cell, bridge, net, prefs, setPrefs, useCell } from './store.ts';
import { Float, insideOf, type Box } from './Words.tsx';

type Find = ReturnType<typeof finder>;
const KEY = new PluginKey<DecorationSet>('proof'), checks = new Map<string, Mistake[]>();
/** Blocks still to be read, in all the boxes on screen. */
export const reading = new Cell(0);
/** The boxes on screen, and the names that each one knows. */
const open = new Map<EditorView, { current: Find }>();
const wordsOf = (n: Node) => n.textBetween(0, n.content.size, undefined, '\ufffc'), same = (m: { wrong: string; fix: string }) => `${m.wrong}\n${m.fix}`.toLowerCase();
const blocks = (doc: Node, least = 2) => { const l: { at: number; text: string }[] = []; doc.descendants((n, at) => { if (!n.isTextblock) return true; const text = wordsOf(n); if (countWords(text) >= least) l.push({ at: at + 1, text }); return false; }); return l; };

/** `find`: names of the story, which are never mistakes. */
export const proof = (find: { current: Find }) => Extension.create({ name: 'proof', addProseMirrorPlugins: () => [proofPlugin(find), typosPlugin()] });
export function proofPlugin(find: { current: Find }) {
  const mark = (doc: Node, was: DecorationSet) => {
    const l: Decoration[] = [], no = new Set(prefs.value.ignored); if (prefs.value.unchecked || !net.value.ai.check) return DecorationSet.empty;
    for (const { at, text } of blocks(doc)) {
      const known = checks.get(text);
      // Until the block is read again, the marks on words that did not change stay.
      if (!known) { l.push(...was.find(at, at + text.length).filter((x) => doc.textBetween(x.from, x.to) === x.spec.wrong)); continue; }
      const names = known.length ? find.current(text) : [];
      for (const m of known) if (!no.has(same(m)) && !names.some((x) => x.from <= m.from && x.to >= m.to)) l.push(Decoration.inline(at + m.from, at + m.to, { class: `mistake ${m.kind}`, 'data-fix': m.fix, 'data-why': m.why, 'data-wrong': m.wrong }, { wrong: m.wrong }));
    }
    return DecorationSet.create(doc, l);
  };
  return new Plugin({ key: KEY, state: { init: (_, s) => mark(s.doc, DecorationSet.empty), apply: (t, was, _old, s) => (t.docChanged ? mark(s.doc, was.map(t.mapping, t.doc)) : t.getMeta(KEY) ? mark(s.doc, was) : was) }, props: { decorations: (s) => KEY.getState(s) },
    view: (v) => { open.set(v, find); soon(400); return { update: (_, was) => { if (was.doc.eq(v.state.doc)) return; typed = Date.now(); if (asked?.v === v && !blocks(v.state.doc).some((b) => b.text === asked!.text)) drop(); soon(); }, destroy: () => { open.delete(v); if (asked?.v === v) drop(); soon(0); } }; } });
}
// ---- Typos. The browser marks them too, but forgets the marks of a whole paragraph as soon as a name is found in it: so it does not check, and the marks are ours.
const TYPOS = new PluginKey<{ all: DecorationSet; typing: boolean }>('typos'), wrongs = new Map<string, boolean>();
const asking = new Set<string>();
/** This person has added a word to the dictionary. */
export const learn = (word: string) => { wrongs.set(word, false); redraw(); };
function typosIn(text: string) {
  const all = spelledIn(text); if (wrongs.size > 50e3) wrongs.clear();
  // A new word is right until the dictionaries have answered.
  for (const { word } of all) if (!wrongs.has(word)) { wrongs.set(word, false); if (!asking.size) queueMicrotask(askAll); asking.add(word); }
  return all.filter((w) => wrongs.get(w.word) && !inName(w.word));
}
async function askAll() {
  const words = [...asking], bad = (asking.clear(), await bridge.misspelled(words).catch((e: Error) => { console.error(e); return []; })); if (!bad.length) return;
  for (const w of bad) wrongs.set(w, true); redraw();
}
/** After the names and the marks of the model, which come first. */
export function typosPlugin() {
  const mark = (s: EditorState) => {
    const l: Decoration[] = [], marked = KEY.getState(s), no = new Set(prefs.value.ignored?.map((x) => x.split('\n')[0]));
    for (const { at, text } of blocks(s.doc, 1)) for (const w of typosIn(text)) if (!no.has(w.word.toLowerCase()) && !marked?.find(at + w.from, at + w.to).some((x) => x.from < at + w.to && x.to > at + w.from)) l.push(Decoration.inline(at + w.from, at + w.to, { class: 'typo', 'data-word': w.word }));
    return DecorationSet.create(s.doc, l);
  };
  return new Plugin({ key: TYPOS, state: { init: (_, s) => ({ all: mark(s), typing: false }), apply: (t, was, _old, s) => (t.docChanged ? { all: mark(s), typing: true } : t.getMeta(KEY) || t.getMeta(NAMES) ? { ...was, all: mark(s) } : was.typing && (t.selectionSet || t.getMeta(TYPOS)) ? { ...was, typing: false } : was) },
    props: {
      // Not the word that is being written.
      decorations: (s) => { const { all, typing } = TYPOS.getState(s)!, { empty, from } = s.selection, here = typing && empty ? all.find(from, from) : []; return here.length ? all.remove(here) : all; },
      handleDOMEvents: { blur: (v) => { if (TYPOS.getState(v.state)!.typing) v.dispatch(v.state.tr.setMeta(TYPOS, true)); return false; } },
    } });
}
const redraw = () => { for (const v of open.keys()) if (!v.isDestroyed) v.dispatch(v.state.tr.setMeta(KEY, true)); };
export const mistakesIn = (e: Editor) => KEY.getState(e.state)?.find().length ?? 0;

interface Asked { v: EditorView; id: string; text: string; off?: boolean }
let asked: Asked | null = null, timer = 0, typed = 0;
/** Nobody waits for this answer any more: a slow server has better things to do. */
const drop = () => { if (asked && !asked.off) { asked.off = true; bridge.hush(asked.id); } };
const wanted = () => !!net.value.ai.check && !prefs.value.unchecked, soon = (wait = 1500) => { clearTimeout(timer); timer = window.setTimeout(() => void next(), wait); };
/** Reads one block at a time, once nobody has typed for a moment: first the one where somebody writes. */
async function next(): Promise<void> {
  const rest = typed + 1400 - Date.now(); if (rest > 0) return soon(rest);
  const todo = !wanted() ? [] : [...open].sort(([a], [b]) => Number(b.hasFocus()) - Number(a.hasFocus())).flatMap(([v, find]) => { const { from } = v.state.selection, here = (b: { at: number; text: string }) => Number(from >= b.at && from <= b.at + b.text.length); return blocks(v.state.doc).filter((b) => !checks.has(b.text)).sort((a, b) => here(b) - here(a)).map(({ text }) => ({ v, find, text })); });
  reading.set(new Set(todo.map((x) => x.text)).size); if (asked || !todo.length) return;
  const { v, find, text } = todo[0], names = find.current(text), id = newId(), mine: Asked = { v, id, text }; asked = mine; let wait = 0;
  try { checks.set(text, readMistakes(text, await bridge.ask(id, 'check', { text, names: [...new Set(names.map((x) => text.slice(x.from, x.to)))] }), names)); if (checks.size > 3000) checks.delete(checks.keys().next().value!); } catch { wait = mine.off ? 50 : 20e3; }
  asked = null; redraw(); if (wait) soon(wait); else void next();
}
let was = '';
const changed = () => { const k = JSON.stringify([wanted(), net.value.ai.check, prefs.value.ignored?.length]); if (k === was) return; was = k; if (!wanted()) drop(); redraw(); soon(100); };
prefs.watch(changed); net.watch(changed);

const rangeOf = (el: HTMLElement) => { const v = [...open.keys()].filter((x) => !x.isDestroyed && x.dom.contains(el)).sort((a, b) => (a.dom.contains(b.dom) ? 1 : -1))[0]; if (!v) return; const at = v.posAtDOM(el, 0), r = [KEY.getState(v.state), TYPOS.getState(v.state)?.all].flatMap((l) => l?.find(at, at + 1) ?? []).find((x) => x.from <= at && x.to > at); return r && { v, from: r.from, to: r.to }; };
/** Puts the correction in the text, with the format of the words it replaces. */
export function correct(el: HTMLElement, fix = el.dataset.fix ?? '') { const r = rangeOf(el); if (r) r.v.dispatch(fix ? r.v.state.tr.insertText(fix, r.from, r.to) : r.v.state.tr.delete(r.from, r.to)); }

const at = new Cell<{ el: HTMLElement; box: Box } | null>(null);
document.addEventListener('click', (e) => { const el = (e.target as Element).closest?.<HTMLElement>('.mistake'); if (el && !(e.target as Element).closest('[data-sheet]') && getSelection()?.isCollapsed !== false) requestAnimationFrame(() => { const box = [...el.getClientRects()].find((r) => e.clientY >= r.top && e.clientY <= r.bottom) ?? el.getClientRects()[0]; if (box) at.set({ el, box }); }); });
export function MistakeCard() {
  const c = useCell(at); if (!c) return null;
  const { fix = '', wrong = '', why } = c.el.dataset, kind = c.el.classList.contains('spelling') ? 'Spelling' : c.el.classList.contains('vocabulary') ? 'Vocabulary' : 'Grammar';
  return <Float key={wrong + c.box.top + c.box.left} box={c.box} inside={insideOf(c.el)} label={`${kind}: ${wrong}`} onClose={() => { if (at.value === c) at.set(null); }}><div className="define"><h4><s>{wrong}</s> {fix || <i>nothing</i>}</h4>{why && <p>{why}</p>}<small>{kind}, found by {net.value.ai.check}</small></div><hr /><Item icon={Check} onClick={() => correct(c.el)}>{fix ? `Change to “${fix}”` : 'Remove it'}</Item><Item icon={X} onClick={() => setPrefs({ ignored: [...(prefs.value.ignored ?? []), same({ wrong, fix })].slice(-1000) })}>Leave it as it is</Item></Float>;
}
