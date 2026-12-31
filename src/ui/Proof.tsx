// Marks spelling, grammar and vocabulary mistakes that the model of the server finds. On screen only, for this person only.
import { Extension, type Editor } from '@tiptap/core';
import type { Node } from '@tiptap/pm/model';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet, type EditorView } from '@tiptap/pm/view';
import { Check, X } from 'lucide-react';
import { readMistakes, type Mistake } from '../core/assistant.ts';
import { newId } from '../core/model.ts';
import type { finder } from '../core/names.ts';
import { countWords } from '../core/text.ts';
import { Item } from './bits.tsx';
import { Cell, bridge, net, prefs, setPrefs, useCell } from './store.ts';
import { Float, type Box } from './Words.tsx';

type Find = ReturnType<typeof finder>;
const KEY = new PluginKey<DecorationSet>('proof'), checks = new Map<string, Mistake[]>();
/** Blocks still to be read, in all the boxes on screen. */
export const reading = new Cell(0);
/** The boxes on screen, and the names that each one knows. */
const open = new Map<EditorView, { current: Find }>();
const wordsOf = (n: Node) => n.textBetween(0, n.content.size, undefined, '\ufffc'), same = (m: { wrong: string; fix: string }) => `${m.wrong}\n${m.fix}`.toLowerCase();
const blocks = (doc: Node) => { const l: { at: number; text: string }[] = []; doc.descendants((n, at) => { if (!n.isTextblock) return true; const text = wordsOf(n); if (countWords(text) > 1) l.push({ at: at + 1, text }); return false; }); return l; };

/** `find`: names of the story, which are never mistakes. */
export const proof = (find: { current: Find }) => Extension.create({ name: 'proof', addProseMirrorPlugins: () => [proofPlugin(find)] });
export function proofPlugin(find: { current: Find }) {
  const mark = (doc: Node, was: DecorationSet) => {
    const l: Decoration[] = [], no = new Set(prefs.value.ignored); if (prefs.value.unchecked || !net.value.ai.check) return DecorationSet.empty;
    for (const { at, text } of blocks(doc)) {
      const known = checks.get(text);
      // Until the block is read again, the marks on words that did not change stay.
      if (!known) { l.push(...was.find(at, at + text.length).filter((x) => doc.textBetween(x.from, x.to) === x.spec.wrong)); continue; }
      const names = known.length ? find.current(text) : [];
      for (const m of known) if (!no.has(same(m)) && !names.some((x) => x.from <= m.from && x.to >= m.to)) l.push(Decoration.inline(at + m.from, at + m.to, { class: `mistake ${m.kind}`, 'data-fix': m.fix, 'data-why': m.why, 'data-wrong': m.wrong, spellcheck: 'false' }, { wrong: m.wrong }));
    }
    return DecorationSet.create(doc, l);
  };
  return new Plugin({ key: KEY, state: { init: (_, s) => mark(s.doc, DecorationSet.empty), apply: (t, was, _old, s) => (t.docChanged ? mark(s.doc, was.map(t.mapping, t.doc)) : t.getMeta(KEY) ? mark(s.doc, was) : was) }, props: { decorations: (s) => KEY.getState(s) },
    view: (v) => { open.set(v, find); soon(400); return { update: (_, was) => { if (was.doc.eq(v.state.doc)) return; typed = Date.now(); if (asked?.v === v && !blocks(v.state.doc).some((b) => b.text === asked!.text)) drop(); soon(); }, destroy: () => { open.delete(v); if (asked?.v === v) drop(); soon(0); } }; } });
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

const rangeOf = (el: HTMLElement) => { const v = [...open.keys()].filter((x) => !x.isDestroyed && x.dom.contains(el)).sort((a, b) => (a.dom.contains(b.dom) ? 1 : -1))[0]; if (!v) return; const at = v.posAtDOM(el, 0), r = KEY.getState(v.state)?.find(at, at + 1).find((x) => x.from <= at && x.to > at); return r && { v, from: r.from, to: r.to }; };
/** Puts the correction in the text, with the format of the words it replaces. */
export function correct(el: HTMLElement) { const r = rangeOf(el), fix = el.dataset.fix ?? ''; if (r) r.v.dispatch(fix ? r.v.state.tr.insertText(fix, r.from, r.to) : r.v.state.tr.delete(r.from, r.to)); }

const at = new Cell<{ el: HTMLElement; box: Box } | null>(null);
document.addEventListener('click', (e) => { const el = (e.target as Element).closest?.<HTMLElement>('.mistake'); if (el && !(e.target as Element).closest('[data-sheet]') && getSelection()?.isCollapsed !== false) requestAnimationFrame(() => { const box = [...el.getClientRects()].find((r) => e.clientY >= r.top && e.clientY <= r.bottom) ?? el.getClientRects()[0]; if (box) at.set({ el, box }); }); });
export function MistakeCard() {
  const c = useCell(at); if (!c) return null;
  const { fix = '', wrong = '', why } = c.el.dataset, kind = c.el.classList.contains('spelling') ? 'Spelling' : c.el.classList.contains('vocabulary') ? 'Vocabulary' : 'Grammar';
  return <Float key={wrong + c.box.top + c.box.left} box={c.box} label={`${kind}: ${wrong}`} onClose={() => { if (at.value === c) at.set(null); }}><div className="define"><h4><s>{wrong}</s> {fix || <i>nothing</i>}</h4>{why && <p>{why}</p>}<small>{kind}, found by {net.value.ai.check}</small></div><hr /><Item icon={Check} onClick={() => correct(c.el)}>{fix ? `Change to “${fix}”` : 'Remove it'}</Item><Item icon={X} onClick={() => setPrefs({ ignored: [...(prefs.value.ignored ?? []), same({ wrong, fix })].slice(-1000) })}>Leave it as it is</Item></Float>;
}
