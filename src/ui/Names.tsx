// Characters, locations and words of the glossary in a text: a faint line under the name, and a small card on a click. Nothing is added to the text itself.
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { Extension } from '@tiptap/core';
import type { Node } from '@tiptap/pm/model';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet, type EditorView } from '@tiptap/pm/view';
import { PanelRight } from 'lucide-react';
import { isLive, sheetsOf, type Data } from '../core/model.ts';
import { finder, fullName } from '../core/names.ts';
import { wordsOf } from '../core/text.ts';
import { Item } from './bits.tsx';
import { Glance, OpenIt } from './Cast.tsx';
import { about, openSheet, prefs, useData, useUi } from './store.ts';

export type Find = ReturnType<typeof finder>;
/** Finds names in a text of the story. A new function only when somebody or some place is called differently. */
export function useNames(self = ''): Find {
  const d = useData(), { story } = useUi();
  if (last.sheets !== d.sheets || last.story !== story) { const key = JSON.stringify((['character', 'location', 'term'] as const).flatMap((k) => sheetsOf(d, story, k)).map((s) => [s.id, s.title, s.aka, s.titles, s.kind === 'character' ? fullName(d, s) : undefined])); last = { ...(key === last.key ? last : { all: new Map(), words: new Set((JSON.parse(key) as [string, string, string[]?, string[]?, ReturnType<typeof fullName>?][]).flatMap(([, title, aka, titles, full]) => [title, ...(aka ?? []), ...(titles ?? []), ...(full?.forms ?? [])]).flatMap(wordsOf).map((w) => w.word.toLowerCase())) }), sheets: d.sheets, story, key }; }
  if (!last.all.has(self)) last.all.set(self, finder(d, story, self || undefined));
  return last.all.get(self)!;
}
/** Shared by every box on screen. */
let last: { sheets?: Data['sheets']; story: string; key: string; all: Map<string, Find>; words: Set<string> } = { story: '', key: '', all: new Map(), words: new Set() };
/** A word of a name in this story: no dictionary has it, and still it is not a typo. */
export const inName = (word: string) => last.words.has(word.toLowerCase());

export const NAMES = new PluginKey<DecorationSet>('names'), KEY = NAMES;
/** Marks the names in the editor, on screen only: the shared text does not change. */
export const names = (find: { current: Find }) => Extension.create({ name: 'names', addProseMirrorPlugins: () => [namesPlugin(find)] });
export function namesPlugin(find: { current: Find }) {
  const mark = (doc: Node) => { const l: Decoration[] = []; doc.descendants((n, at) => { if (!n.isTextblock) return true; for (const x of find.current(n.textBetween(0, n.content.size, undefined, '\ufffc'))) l.push(Decoration.inline(at + 1 + x.from, at + 1 + x.to, { class: 'named', 'data-sheet': x.sheet })); return false; }); return DecorationSet.create(doc, l); };
  return new Plugin({ key: KEY, state: { init: (_, s) => mark(s.doc), apply: (t, was, _old, s) => (t.docChanged || t.getMeta(KEY) ? mark(s.doc) : was) }, props: { decorations: (s) => KEY.getState(s) } });
}
export const remark = (v: EditorView) => v.dispatch(v.state.tr.setMeta(KEY, true));

/** The card of the name that was clicked, wherever it is written. It never takes the keyboard: typing goes on, and closes it. */
export function NameCard() {
  const d = useData(), u = useUi(), [at, setAt] = useState<{ sheet: string; of: HTMLElement; line: number; box: DOMRect }>(), ref = useRef<HTMLDivElement>(null), s = at && isLive(d, at.sheet) ? d.sheets.get(at.sheet) : undefined;
  useEffect(() => {
    const shown = () => !!ref.current?.matches(':popover-open'), hide = () => { if (shown()) ref.current!.hidePopover(); };
    // A name can go over two lines: the card belongs to the one that was clicked. One frame later, the page has settled.
    const open = (e: HTMLElement, y: number) => { const line = Math.max(0, [...e.getClientRects()].findIndex((r) => y >= r.top && y <= r.bottom)); requestAnimationFrame(() => { const box = e.getClientRects()[line]; if (box) setAt({ sheet: e.dataset.sheet!, of: e, line, box }); }); };
    const click = (e: MouseEvent) => { const el = (e.target as Element).closest<HTMLElement>('[data-sheet]'); if (el && !el.closest('a') && getSelection()?.isCollapsed !== false) open(el, e.clientY); };
    const key = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement, done = () => { e.preventDefault(); e.stopPropagation(); };
      if ((e.key === 'Enter' || e.key === ' ') && t.matches('[role=button][data-sheet]')) { open(t, -1); done(); }
      else if (!shown() || ['Shift', 'Control', 'Alt', 'Meta', 'Tab'].includes(e.key)) return;
      else if (e.key === 'Escape') { hide(); done(); } else if (!ref.current!.contains(t)) hide();
    };
    // It follows its name, and closes once the name is out of sight.
    const scroll = (e: Event) => { const area = e.target as HTMLElement; if (!shown() || ref.current!.contains(area)) return; setAt((a) => { const box = a?.of.getClientRects()[a.line], r = area.getBoundingClientRect?.(); if (a && box && !(r && area.contains(a.of) && (box.bottom < r.top || box.top > r.bottom))) return { ...a, box }; hide(); return a; }); };
    document.addEventListener('click', click); document.addEventListener('keydown', key, true); document.addEventListener('scroll', scroll, true);
    return () => { document.removeEventListener('click', click); document.removeEventListener('keydown', key, true); document.removeEventListener('scroll', scroll, true); };
  }, []);
  useLayoutEffect(() => { const e = ref.current; if (at && e && !e.matches(':popover-open')) e.showPopover(); }, [at]);
  if (!at || !s) return null;
  const { left, top, width, height } = at.box;
  return <><i style={{ position: 'fixed', left, top, width, height, pointerEvents: 'none', anchorName: '--named' } as CSSProperties} />
    <div ref={ref} popover="auto" className="menu" role="group" aria-label={s.title} style={{ positionAnchor: '--named' } as CSSProperties}><Glance s={s} /><hr />
      {u.panel === 'read' || about.second ? <Item icon={PanelRight} onClick={() => openSheet(s.id)}>{about.second ? 'Show it here' : prefs.value.second ? 'Show in the second window' : 'Keep open beside the story'}</Item> : <OpenIt s={s} />}</div></>;
}
