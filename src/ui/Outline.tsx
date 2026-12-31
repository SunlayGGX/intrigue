// The tree of chapters, sections and scenes, on the left. Drag to reorder, close what is not needed now, right-click for more.
import { useEffect, useRef, useState, type DragEvent, type PointerEvent } from 'react';
import { ChevronRight, ChevronsDownUp, ChevronsUpDown, CircleDashed, Flag, Hourglass, MessageSquare, Plus, Scissors, Split, Tent, Trash2 } from 'lucide-react';
import { around, chapterNumber, chaptersOf, commentsOn, contextOf, optionsOf, scenesIn, scenesOf, sectionsIn, sectionsOf, type Chapter, type Data, type Scene, type Section, type Sheet } from '../core/model.ts';
import { many } from '../core/text.ts';
import { IconButton, cx } from './bits.tsx';
import { menuFor } from './PageMenu.tsx';
import { Shelves } from './Shelves.tsx';
import { addChapter, addContext, addScene, addSection, go, keep, moveChapter, moveScene, moveSection, moveSheet, newsOf, people, prefs, setPrefs, useCell, useData, useUi } from './store.ts';

/** How a scene weighs in the story, in one glyph: on the thread, beside it, or missing. */
export const Bead = ({ scene: s }: { scene: Scene }) => s.kind === 'gap' ? <CircleDashed size={13} className="bead gap" /> : s.kind === 'ending' ? <Flag size={13} className="bead end" fill="currentColor" /> : <span className={cx('bead', s.need === 'optional' && 'hollow', s.cut === 'cut' && 'out')} />;
export const titleOf = (s: { title: string; kind?: string }) => s.title || (s.kind === 'gap' ? 'Something is missing' : 'Untitled');
export const chapterName = (d: Data, c: Chapter) => (c.title ? `${chapterNumber(d, c)}: ${c.title}` : chapterNumber(d, c));

type Drag = { kind: 'scene' | 'section' | 'chapter' | Sheet['kind']; id: string };
export function Outline() {
  const d = useData(), u = useUi(), p = useCell(prefs), here = useCell(people), list = useRef<HTMLDivElement>(null), [drag, setDrag] = useState<Drag | null>(null), [over, setOver] = useState('');
  const story = d.stories.get(u.story), before = contextOf(d, u.story), chapters = chaptersOf(d, u.story), folded = new Set(p.folded), all = [...chapters, ...sectionsOf(d, u.story)].map((x) => x.id), closed = all.length > 0 && all.every((id) => folded.has(id)), above = around(d, u.page).map((x) => x.id);
  const fold = (ids: string[], on: boolean) => keep('folded', ids, on);
  // A page picked elsewhere is never hidden: what it is in opens, and the list goes to it.
  useEffect(() => {
    if (above.some((id) => folded.has(id))) fold(above, false);
    const t = requestAnimationFrame(() => list.current?.querySelector('.row.on')?.scrollIntoView({ block: 'nearest' })); return () => cancelAnimationFrame(t);
  }, [u.page]);
  const done = () => { setDrag(null); setOver(''); };
  /** Between two rows of the same kind. */
  const zone = (kind: Drag['kind'], key: string, drop: (after: boolean) => void) => ({
    onDragOver: (e: DragEvent<HTMLElement>) => { if (drag?.kind !== kind) return; e.preventDefault(); e.stopPropagation(); const r = e.currentTarget.getBoundingClientRect(); setOver(`${key} ${e.clientY > r.top + r.height / 2 ? 'after' : 'before'}`); },
    onDrop: (e: DragEvent<HTMLElement>) => { if (drag?.kind !== kind) return; e.preventDefault(); e.stopPropagation(); const r = e.currentTarget.getBoundingClientRect(); drop(e.clientY > r.top + r.height / 2); done(); },
  });
  /** Onto the row of the chapter or section that will hold it. */
  const into = (kind: Drag['kind'], key: string, drop: () => void) => ({
    onDragOverCapture: (e: DragEvent) => { if (drag?.kind === kind) { e.preventDefault(); setOver(`${key} in`); } },
    onDropCapture: (e: DragEvent) => { if (drag?.kind === kind) { e.preventDefault(); drop(); done(); } },
  });
  const grab = (x: Drag) => ({ draggable: true, onDragStart: (e: DragEvent) => { e.stopPropagation(); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', ''); setDrag(x); }, onDragEnd: done });
  const mark = (key: string) => (over.startsWith(`${key} `) ? `drop-${over.slice(key.length + 1)}` : '');
  const open = (id: string) => ({ onClick: () => go({ page: id }), onDoubleClick: () => go({ page: id, view: 'page' }) });
  const head = (x: Chapter | Section, name: string) => { const shut = folded.has(x.id); return { shut, className: cx('row head', u.page === x.id && 'on', shut && above.includes(x.id) && 'holds', mark(x.id)), onContextMenu: menuFor(x.id), chevron: <button className="fold" aria-expanded={!shut} aria-label={`${shut ? 'Expand' : 'Collapse'} ${name}`} title={shut ? 'Expand' : 'Collapse'} onClick={() => fold([x.id], !shut)}><ChevronRight size={15} /></button> }; };
  /** What a closed row does not show: how many scenes, and whether one is new. */
  const hidden = (id: string) => { const scenes = scenesOf(d, id); return <small title={many(scenes.length, 'scene')}>{scenes.length}{scenes.some((x) => newsOf(p, x)) && <b className="news" title="Something in it is new to you" />}</small>; };

  const section = (s: Section, i: number, chapter?: string) => {
    const scenes = scenesIn(d, s.id), name = s.title || 'Untitled section', { shut, chevron, ...row } = head(s, name);
    return <section key={s.id} data-tint={s.tint}>
      <div {...row} {...grab({ kind: 'section', id: s.id })} {...zone('section', s.id, (after) => moveSection(drag!.id, chapter, i + (after ? 1 : 0)))} {...into('scene', s.id, () => moveScene(drag!.id, s.id, 0))}>
        {chevron}<button className="name" {...open(s.id)}><i className="dot" /><span>{name}</span></button>{shut && hidden(s.id)}
        <IconButton icon={Plus} size={15} label={`Add a scene to ${name}`} onClick={() => go({ page: addScene(s.id, scenes.length) })} />
      </div>
      {!shut && <div className="in">{scenes.map((x, k) => {
        const news = newsOf(p, x), talk = commentsOn(d, x.id).filter((c) => !c.done && !c.re).length, who = here.filter((q) => q.page === x.id);
        return <button key={x.id} className={cx('row scene', u.page === x.id && 'on', x.cut === 'cut' && 'cut', mark(x.id))} {...open(x.id)} onContextMenu={menuFor(x.id)} {...grab({ kind: 'scene', id: x.id })} {...zone('scene', x.id, (after) => moveScene(drag!.id, s.id, k + (after ? 1 : 0)))}>
          <Bead scene={x} /><span className={cx(!x.title && 'faint')}>{titleOf(x)}</span>
          <small>{who.map((q) => <i key={q.id} className="dot" style={{ background: q.color }} title={`${q.name} is here`} />)}{x.pole && !d.poles.get(x.pole)?.gone && <Tent size={13} aria-label="Tentpole" />}{optionsOf(d, x.id).length > 0 && <Split size={13} aria-label="Player choice" />}{x.cut === 'maybe' && <Scissors size={12} aria-label="Can be cut" />}{talk > 0 && <em title={`${talk} open comments`}><MessageSquare size={12} />{talk}</em>}{news && <b className="news" title={news === 'new' ? 'You have not read it yet' : 'Changed since you read it'} />}</small>
        </button>;
      })}</div>}
    </section>;
  };
  /** Gives the list of characters, locations and notes more or less room. */
  const tall = (px: number) => setPrefs({ shelves: Math.round(Math.max(96, Math.min(innerHeight * 0.7, px)) ) }), split = (e: PointerEvent<HTMLElement>) => {
    const from = e.clientY + (e.currentTarget.nextElementSibling as HTMLElement).offsetHeight, pull = (m: globalThis.PointerEvent) => tall(from - m.clientY), up = () => { removeEventListener('pointermove', pull); removeEventListener('pointerup', up); };
    e.preventDefault(); addEventListener('pointermove', pull); addEventListener('pointerup', up);
  };
  if (!story) return null;
  return <nav className="outline" aria-label="Outline">
    <div className={cx('row head story', u.page === story.id && 'on')}><button className="name" onClick={() => go({ page: story.id, view: 'page' })}><span>{story.title || 'Untitled story'}</span></button><IconButton icon={closed ? ChevronsUpDown : ChevronsDownUp} size={15} label={closed ? 'Expand all' : 'Collapse all'} onClick={() => fold(all, !closed)} /></div>
    <div className="outline-list" ref={list}>
      {before.map((c) => <button key={c.id} className={cx('row before', u.page === c.id && 'on')} title={chapterName(d, c)} {...open(c.id)} onContextMenu={menuFor(c.id)}><Hourglass size={15} /><span>{c.title || chapterNumber(d, c)}</span>{newsOf(p, c) && <small><b className="news" title="New to you, or changed since you read it" /></small>}</button>)}
      {!before.length && <button className="row before faint" title="What happened before the first scene, for people who are new to it" onClick={() => go({ page: addContext(u.story), view: 'page' })}><Hourglass size={15} /><span>Before the story…</span></button>}
      {sectionsIn(d, u.story).map((s, i) => section(s, i))}{chapters.map((c, n) => {
      const { shut, chevron, className, ...row } = head(c, chapterName(d, c));
      return <div key={c.id}>
        <div {...row} className={cx(className, 'chapter')} {...grab({ kind: 'chapter', id: c.id })} {...zone('chapter', c.id, (after) => moveChapter(drag!.id, n + (after ? 1 : 0)))} {...into('section', c.id, () => moveSection(drag!.id, c.id, 0))}>
          {chevron}<button className="name" title={chapterName(d, c)} {...open(c.id)}>{c.title && <i>{n + 1}</i>}<span>{c.title || chapterNumber(d, c)}</span></button>{shut && hidden(c.id)}
          <IconButton icon={Plus} size={15} label={`Add a section to ${chapterName(d, c)}`} onClick={() => go({ page: addSection(u.story, c.id) })} />
        </div>
        {!shut && <div className="in">{sectionsIn(d, u.story, c.id).map((s, i) => section(s, i, c.id))}</div>}
      </div>;
    })}</div>
    <footer><button className="btn quiet" onClick={() => go({ page: addChapter(u.story) })}><Plus size={16} />Chapter</button><button className="btn quiet" onClick={() => go({ page: addSection(u.story) })}><Plus size={16} />Section</button><span className="grow" /><IconButton icon={Trash2} size={16} label="Deleted pages" onClick={() => go({ panel: 'trash' })} /></footer>
    <div className="split" role="separator" aria-orientation="horizontal" aria-label="Room for characters, locations and side notes" title="Drag to resize, double-click to reset" tabIndex={0} onPointerDown={split} onDoubleClick={() => setPrefs({ shelves: undefined })} onKeyDown={(e) => { const n = { ArrowUp: 24, ArrowDown: -24 }[e.key]; if (n) { e.preventDefault(); tall((e.currentTarget.nextElementSibling as HTMLElement).offsetHeight + n); } }} />
    <div className={cx('shelves', !!p.shelves && 'sized')} style={{ height: p.shelves }}><Shelves page={u.page} row={(s, i) => ({ ...grab({ kind: s.kind, id: s.id }), ...zone(s.kind, s.id, (after) => moveSheet(drag!.id, i + (after ? 1 : 0))), className: mark(s.id) })} /></div>
  </nav>;
}
