// Every box for plain words: titles, one-liners, notes, comments, questions. It finds the names of the story and shows mistakes, like the text of a page.
import { useEffect, useLayoutEffect, useRef } from 'react';
import { baseKeymap, splitBlock } from '@tiptap/pm/commands';
import { history, redo, undo } from '@tiptap/pm/history';
import { keymap } from '@tiptap/pm/keymap';
import { Fragment, Schema, Slice, type Node } from '@tiptap/pm/model';
import { EditorState, Selection, type Transaction } from '@tiptap/pm/state';
import { EditorView } from '@tiptap/pm/view';
import { cx } from './bits.tsx';
import { namesPlugin, remark, useNames, type Find } from './Names.tsx';
import { proofPlugin } from './Proof.tsx';

const plain = new Schema({ nodes: { doc: { content: 'line+' }, line: { content: 'text*', parseDOM: [{ tag: 'div' }, { tag: 'p' }], toDOM: () => ['div', 0] }, text: {} } });
const linesOf = (s: string) => s.split('\n').map((l) => plain.node('line', null, l ? [plain.text(l)] : []));
const wordsIn = (d: Node) => d.textBetween(0, d.content.size, '\n');
/** Changes only what differs, so that the caret stays where it is. */
function put(s: EditorState, text: string): Transaction {
  const next = plain.node('doc', null, linesOf(text)), from = s.doc.content.findDiffStart(next.content), end = s.doc.content.findDiffEnd(next.content); if (from === null || !end) return s.tr;
  const more = Math.max(0, from - Math.min(end.a, end.b)); return s.tr.replace(from, end.a + more, next.slice(from, end.b + more));
}
const none: { current: Find } = { current: () => [] };

/** `lines`: Enter makes a new line. `name`: holds a name, so nothing in it is a mistake or another name. `self`: the sheet it is about. With the class `draft` it has its own undo, else its words belong to the story and to the undo of the window. */
export function Field({ value, onChange, placeholder, label, className, lines, onEnter, autoFocus, name, self }: { value: string; onChange(v: string): void; placeholder?: string; label: string; className?: string; name?: boolean; self?: string; lines?: boolean; onEnter?(): void; autoFocus?: boolean }) {
  const ref = useRef<HTMLDivElement>(null), view = useRef<EditorView>(null), find = useNames(self), known = useRef(find), now = useRef({ onChange, onEnter, lines }); known.current = find; now.current = { onChange, onEnter, lines };
  useLayoutEffect(() => {
    const draft = !!className?.split(' ').includes('draft'), one = (s: string) => (now.current.lines ? s.replace(/\r\n?/g, '\n') : s.replace(/\s*[\r\n]+\s*/g, ' '));
    const v = view.current = new EditorView({ mount: ref.current! }, {
      state: EditorState.create({ doc: plain.node('doc', null, linesOf(value)), plugins: [...(draft ? [history(), keymap({ 'Mod-z': undo, 'Mod-y': redo, 'Shift-Mod-z': redo })] : []), keymap(baseKeymap), ...(name ? [] : [namesPlugin(known), proofPlugin(known)])] }),
      dispatchTransaction(t) {
        let s = v.state.apply(t); if (!now.current.lines && s.doc.childCount > 1) s = s.apply(put(s, one(wordsIn(s.doc)))); // something was dropped on it
        v.updateState(s); if (t.docChanged && !t.getMeta('outside')) now.current.onChange(wordsIn(s.doc));
      },
      clipboardTextSerializer: (s) => s.content.textBetween(0, s.content.size, '\n'),
      handlePaste(_, e) { const t = e.clipboardData?.getData('text/plain'); if (!t) return false; v.dispatch(v.state.tr.replaceSelection(new Slice(Fragment.from(linesOf(one(t))), 1, 1)).scrollIntoView()); return true; },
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
  useEffect(() => { if (view.current && !name) remark(view.current); }, [find]);
  useEffect(() => { const v = view.current; if (autoFocus && v) { v.dispatch(v.state.tr.setSelection(Selection.atEnd(v.state.doc))); v.focus(); } }, [autoFocus]);
  return <div ref={ref} className={cx('field', className)} role="textbox" aria-multiline={!!lines} aria-label={label} data-hint={value ? undefined : placeholder ?? label} spellCheck={!name} />;
}
