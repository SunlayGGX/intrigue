// Every box for plain words: titles, one-liners, notes, comments, questions. It finds the names of the story and shows mistakes, like the text of a page.
import { useEffect, useLayoutEffect, useRef } from 'react';
import { baseKeymap, splitBlock } from '@tiptap/pm/commands';
import { history, redo, undo } from '@tiptap/pm/history';
import { keymap } from '@tiptap/pm/keymap';
import { Fragment, Schema, Slice, type Node } from '@tiptap/pm/model';
import { EditorState, Plugin, PluginKey, Selection, type Transaction } from '@tiptap/pm/state';
import { Decoration, DecorationSet, EditorView } from '@tiptap/pm/view';
import { cx } from './bits.tsx';
import { whysAt, type Comment } from '../core/model.ts';
import { locate } from '../core/text.ts';
import { namesPlugin, remark, useNames, type Find } from './Names.tsx';
import { proofPlugin, typosPlugin } from './Proof.tsx';
import { go, useData, useUi } from './store.ts';

const plain = new Schema({ nodes: { doc: { content: 'line+' }, line: { content: 'text*', parseDOM: [{ tag: 'div' }, { tag: 'p' }], toDOM: () => ['div', 0] }, text: {} } });
const linesOf = (s: string) => s.split('\n').map((l) => plain.node('line', null, l ? [plain.text(l)] : []));
const none: Comment[] = [];
const wordsIn = (d: Node) => d.textBetween(0, d.content.size, '\n');
/** Changes only what differs, so that the caret stays where it is. */
function put(s: EditorState, text: string): Transaction {
  const next = plain.node('doc', null, linesOf(text)), from = s.doc.content.findDiffStart(next.content), end = s.doc.content.findDiffEnd(next.content); if (from === null || !end) return s.tr;
  const more = Math.max(0, from - Math.min(end.a, end.b)); return s.tr.replace(from, end.a + more, next.slice(from, end.b + more));
}
const WHYS = new PluginKey<DecorationSet>('whys');
/** Marks the words that the writers explain in a side note. */
function whysPlugin(notes: { current: Comment[] }) {
  const mark = (doc: Node) => { const text = wordsIn(doc), pos = (i: number) => 1 + i + (text.slice(0, i).match(/\n/g)?.length ?? 0); return DecorationSet.create(doc, notes.current.flatMap((c) => { const at = locate(text, c.quote ?? '', c.nth); return at ? [Decoration.inline(pos(at[0]), pos(at[1]), { class: 'explained', 'data-remark': c.id })] : []; })); };
  return new Plugin({ key: WHYS, state: { init: (_, s) => mark(s.doc), apply: (t, was, _old, s) => (t.docChanged || t.getMeta(WHYS) ? mark(s.doc) : was) }, props: { decorations: (s) => WHYS.getState(s) } });
}

/** `of`: the row and the field that it shows, as in “id.hook”, so that the writers can explain words of it. `lines`: Enter makes a new line. `name`: holds a name, so nothing in it is a mistake or another name. `self`: the sheet it is about. With the class `draft` it has its own undo, else its words belong to the story and to the undo of the window. */
export function Field({ of, value, onChange, placeholder, label, className, lines, onEnter, autoFocus, name, self }: { of?: string; value: string; onChange(v: string): void; placeholder?: string; label: string; className?: string; name?: boolean; self?: string; lines?: boolean; onEnter?(): void; autoFocus?: boolean }) {
  const ref = useRef<HTMLDivElement>(null), view = useRef<EditorView>(null), d = useData(), { focus } = useUi(), find = useNames(self), all = useNames(), whys = of ? whysAt(d, of) : none, known = useRef(find), every = useRef(all), notes = useRef(whys), now = useRef({ onChange, onEnter, lines }); known.current = find; every.current = all; notes.current = whys; now.current = { onChange, onEnter, lines };
  useLayoutEffect(() => {
    const draft = !!className?.split(' ').includes('draft'), one = (s: string) => (now.current.lines ? s.replace(/\r\n?/g, '\n') : s.replace(/\s*[\r\n]+\s*/g, ' '));
    const v = view.current = new EditorView({ mount: ref.current! }, {
      state: EditorState.create({ doc: plain.node('doc', null, linesOf(value)), plugins: [...(draft ? [history(), keymap({ 'Mod-z': undo, 'Mod-y': redo, 'Shift-Mod-z': redo })] : []), keymap(baseKeymap), whysPlugin(notes), ...(name ? [] : [namesPlugin(known), proofPlugin(every), typosPlugin()])] }),
      dispatchTransaction(t) {
        let s = v.state.apply(t); if (!now.current.lines && s.doc.childCount > 1) s = s.apply(put(s, one(wordsIn(s.doc)))); // something was dropped on it
        v.updateState(s); if (t.docChanged && !t.getMeta('outside')) now.current.onChange(wordsIn(s.doc));
      },
      clipboardTextSerializer: (s) => s.content.textBetween(0, s.content.size, '\n'),
      handlePaste(_, e) { const t = e.clipboardData?.getData('text/plain'); if (!t) return false; v.dispatch(v.state.tr.replaceSelection(new Slice(Fragment.from(linesOf(one(t))), 1, 1)).scrollIntoView()); return true; },
      handleClick(_v, _p, e) { const c = notes.current.find((x) => x.id === (e.target as HTMLElement).closest<HTMLElement>('[data-remark]')?.dataset.remark); if (c) go({ focus: c.id, side: true, tab: 'notes', panel: '', page: c.on }); return false; },
      handleKeyDown(_, e) {
        if (e.key === 'Escape') { e.stopPropagation(); v.dom.blur(); return true; }
        if (e.key !== 'Enter' || v.composing || e.isComposing) return false;
        if (now.current.lines) splitBlock(v.state, v.dispatch); else if (now.current.onEnter) now.current.onEnter(); else v.dom.blur();
        return true;
      },
      // The undo of the browser knows nothing of ours, and the editor would keep the keys of the window's undo for itself.
      handleDOMEvents: { keydown: (_, e) => !draft && (e.ctrlKey || e.metaKey) && /^[zy]$/i.test(e.key), beforeinput: (_, e) => { if (!e.inputType.startsWith('history')) return false; e.preventDefault(); return true; } },
    });
    return () => { view.current = null; v.destroy(); };
  }, []);
  useLayoutEffect(() => { const v = view.current!; if (wordsIn(v.state.doc) !== value) v.dispatch(put(v.state, value).setMeta('outside', true).setMeta('addToHistory', false)); }, [value]);
  useEffect(() => { if (view.current) remark(view.current); /* a name too: it is no typo any more */ }, [find]);
  useEffect(() => { const v = view.current; v?.dispatch(v.state.tr.setMeta(WHYS, true)); }, [whys]);
  useEffect(() => { if (whys.some((c) => c.id === focus)) ref.current?.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, [focus]);
  useEffect(() => { const v = view.current; if (autoFocus && v) { v.dispatch(v.state.tr.setSelection(Selection.atEnd(v.state.doc))); v.focus(); } }, [autoFocus]);
  return <div ref={ref} className={cx('field', className)} role="textbox" aria-multiline={!!lines} aria-label={label} data-field={of} data-hint={value ? undefined : placeholder ?? label} spellCheck={false} />;
}
