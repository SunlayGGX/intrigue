// What can be done with a chapter, a section or a scene: right-click on it, wherever it is shown.
import { useLayoutEffect, useRef } from 'react';
import { BookMarked, FileText, Map as MapIcon, Plus, Trash2, Ungroup } from 'lucide-react';
import { chapterOf, isLive, scenesIn, scenesOf, sectionsIn, type Data, type Scene } from '../core/model.ts';
import { many } from '../core/text.ts';
import { Item } from './bits.tsx';
import { chapterName, titleOf } from './Outline.tsx';
import { Cell, addChapter, addScene, addSection, erase, go, kindOfPage, rowOf, ungroup, useCell, useData } from './store.ts';

const at = new Cell<{ id: string; x: number; y: number } | null>(null);
/** The `onContextMenu` of anything that stands for a page. */
export const menuFor = (id: string) => (e: { preventDefault(): void; stopPropagation(): void; clientX: number; clientY: number }) => { e.preventDefault(); e.stopPropagation(); at.set({ id, x: e.clientX, y: e.clientY }); };
/** How much a chapter or a section holds. */
export const holds = (d: Data, id: string) => { const c = d.chapters.get(id), scenes = many(scenesOf(d, id).length, 'scene'); return c ? `${many(sectionsIn(d, c.story, id).length, 'section')}, ${scenes}` : scenes; };

export function PageMenu() {
  const d = useData(), m = useCell(at), ref = useRef<HTMLDivElement>(null), row = m && isLive(d, m.id) ? rowOf(d, m.id) : undefined;
  useLayoutEffect(() => {
    const e = ref.current; if (!m || !e) return;
    if (!e.matches(':popover-open')) e.showPopover();
    const r = e.getBoundingClientRect(); e.style.left = `${Math.max(8, Math.min(m.x, innerWidth - r.width - 8))}px`; e.style.top = `${Math.max(8, Math.min(m.y, innerHeight - r.height - 8))}px`;
    e.querySelector('button')?.focus();
  }, [m]);
  if (!m || !row) return null;
  const { id } = m, kind = kindOfPage(d, id), run = (f: () => void) => () => { at.set(null); f(); }, show = (page: string) => go({ page, side: true, tab: 'about' });
  const chapter = chapterOf(d, id), first = kind === 'section' && !!chapter && sectionsIn(d, row.story, chapter.id)[0]?.id === id, home = kind === 'scene' ? (row as Scene).section : '';
  return <div ref={ref} popover="auto" className="menu context" role="group" aria-label={`Actions for ${titleOf(row)}`} onToggle={(e) => { if (!e.currentTarget.matches(':popover-open')) at.set(null); }}>
    <h4>{kind === 'chapter' || kind === 'context' ? chapterName(d, row) : titleOf(row)}</h4>
    <Item icon={FileText} onClick={run(() => go({ page: id, view: 'page' }))}>Open the page</Item>
    {kind === 'scene' && <Item icon={Plus} onClick={run(() => show(addScene(home, scenesIn(d, home).findIndex((s) => s.id === id) + 1)))}>Add a scene after it</Item>}
    {kind === 'section' && <Item icon={Plus} onClick={run(() => show(addScene(id, scenesIn(d, id).length)))}>Add a scene</Item>}
    {kind === 'section' && !first && <Item icon={BookMarked} onClick={run(() => show(addChapter(row.story, id)))}>Start a chapter here</Item>}
    {kind === 'chapter' && <Item icon={Plus} onClick={run(() => show(addSection(row.story, id)))}>Add a section</Item>}
    {(kind === 'character' || kind === 'location') && <Item icon={MapIcon} onClick={run(() => go({ page: id, view: 'map' }))}>Show on the map</Item>}
    <hr />
    {kind === 'chapter' && sectionsIn(d, row.story, id).length > 0 && <Item icon={Ungroup} onClick={run(() => ungroup(id))}>Delete, but keep its sections</Item>}
    <Item danger icon={Trash2} hint={kind === 'chapter' || kind === 'section' ? holds(d, id) : undefined} onClick={run(() => erase(id))}>{kind === 'context' ? 'Delete this page' : `Delete the ${kind}`}</Item>
  </div>;
}
