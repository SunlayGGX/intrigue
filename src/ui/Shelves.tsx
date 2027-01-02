// What is true for the whole story, always at hand: characters, locations, monsters, the words of the team and side notes. A name opens its page, and shows a card under the mouse. Nothing opens inside the list, so it stays short.
import { Fragment, useEffect, useRef, useState, type CSSProperties, type HTMLAttributes } from 'react';
import { ArrowLeft, ArrowRight, ChevronRight, PenLine, Plus } from 'lucide-react';
import { castAt, placesOf } from '../core/cast.ts';
import { RANKS, byLetter, coverOf, letterOf, pinsOf, sheetsOf, type Sheet } from '../core/model.ts';
import { Badge, Glance, SheetFacts, nameOf } from './Cast.tsx';
import { Inspirations } from './Inspiration.tsx';
import { useNames } from './Names.tsx';
import { PartsRead } from './Parts.tsx';
import { Prose, Told, useWhys } from './Prose.tsx';
import { menuFor } from './PageMenu.tsx';
import { Lightbox } from './Page.tsx';
import { IconButton, Pic, cx } from './bits.tsx';
import { about, addSheet, digest, fold, go, markSeen, newsOf, openSheet, prefs, useCell, useData, useTexts, useUi } from './store.ts';

const SHELVES: [Sheet['kind'], string][] = [['character', 'Characters'], ['location', 'Locations'], ['monster', 'Bestiary'], ['term', 'Glossary'], ['note', 'Side notes']];

/** One sheet beside the reader or in the second window, in place of the list, with a way back and to the next one. */
export function SheetRead({ s }: { s: Sheet }) {
  const d = useData(), [big, setBig] = useState(''), top = useRef<HTMLElement>(null), all = sheetsOf(d, s.story, s.kind), n = all.findIndex((x) => x.id === s.id), cover = coverOf(d, s), pictures = pinsOf(d, s.id).filter((x) => x.file), text = digest(s.id), find = useNames(s.id), whys = useWhys(); useTexts();
  useEffect(() => { top.current!.parentElement!.scrollTo(0, 0); }, [s.id]);
  useEffect(() => { const t = setTimeout(() => markSeen(s.id), 1500); return () => clearTimeout(t); }, [s.id, s.at]);
  return <article ref={top} className="sheet" data-page={s.id}>
    <nav><button className="btn quiet" onClick={() => go({ sheet: '' })}><ArrowLeft size={16} />All</button>{about.second && <button className="btn quiet" onClick={() => go({ page: s.id, view: 'page' })}><PenLine size={16} />Write on its page</button>}<span className="grow" />{all.length > 1 && <span className="nth"><IconButton icon={ArrowLeft} size={15} label={`Previous ${WORD[s.kind]}`} disabled={n < 1} onClick={() => go({ sheet: all[n - 1].id })} />{n + 1} of {all.length}<IconButton icon={ArrowRight} size={15} label={`Next ${WORD[s.kind]}`} disabled={n >= all.length - 1} onClick={() => go({ sheet: all[n + 1].id })} /></span>}</nav>
    {cover?.file && <button className="look" aria-label={`Look closer at ${nameOf(s)}`} onClick={() => setBig(cover.id)}><Pic file={cover.file} kind={cover.kind} play={cover.kind === 'video'} text={cover.text} /></button>}
    <h2>{s.title ? <Told text={s.title} of={`${s.id}.title`} bare /> : nameOf(s)}</h2>
    {s.hook && <p className="hook"><Told text={s.hook} of={`${s.id}.hook`} /></p>}
    {s.kind !== 'note' && <SheetFacts s={s} read />}
    {text.text.trim() && <Prose blocks={text.json.content ?? []} data={d} find={find} whys={whys} />}
    <PartsRead id={s.id} data={d} find={find} whys={whys} />
    {pictures.length > 1 && <div className="thumbs">{pictures.filter((x) => x.id !== cover?.id).map((x) => <button key={x.id} aria-label={x.text || 'Look closer'} title={x.text} onClick={() => setBig(x.id)}><Pic thumb file={x.file!} kind={x.kind} text={x.text} /></button>)}</div>}
    <Inspirations id={s.id} read />
    {big && <Lightbox pins={pictures} at={big} onClose={() => setBig('')} onMove={setBig} />}
  </article>;
}
export const WORD: Record<Sheet['kind'], string> = { character: 'character', location: 'location', monster: 'monster', term: 'word', note: 'side note' };

/** `page`: who is not on it is shown fainter. `read`: nothing can be changed. `row`: what makes the rows draggable. */
export function Shelves({ page, read, row }: { page: string; read?: boolean; row?(s: Sheet, i: number): HTMLAttributes<HTMLElement> }) {
  const d = useData(), u = useUi(), p = useCell(prefs), here = new Set(d.sheets.has(page) ? [] : [...castAt(d, page).filter((x) => x.here).map((x) => x.who.id), ...placesOf(d, page).map((s) => s.id)]);
  // The card waits for the mouse to rest. From then on it follows from name to name, and the mouse can go onto it.
  const [peek, setPeek] = useState(''), wait = useRef(0), card = useRef<HTMLDivElement>(null), seen = peek && peek !== page ? d.sheets.get(peek) : undefined;
  const soon = (id: string, ms: number) => { clearTimeout(wait.current); wait.current = window.setTimeout(() => setPeek(id && document.querySelector('[popover=auto]:popover-open') ? '' : id), ms); }, hide = () => { clearTimeout(wait.current); setPeek(''); };
  useEffect(() => () => clearTimeout(wait.current), []);
  useEffect(() => { if (!seen) return; card.current!.showPopover(); window.addEventListener('keydown', hide); return () => window.removeEventListener('keydown', hide); }, [!seen]);
  return <>{SHELVES.map(([kind, title]) => {
    const all = sheetsOf(d, u.story, kind), shut = !!p.folded?.includes(kind), some = all.some((s) => here.has(s.id)), add = (name?: string) => go({ page: addSheet(kind, name), view: 'page' });
    if (read && !all.length) return null;
    return <section key={kind} className="shelf">
      <div className="row head"><button className="fold" aria-expanded={!shut} aria-label={`${shut ? 'Expand' : 'Collapse'} ${title}`} onClick={() => fold([kind], !shut)}><ChevronRight size={15} /></button><button className="name" onClick={() => fold([kind], !shut)}><span>{title}</span></button>{all.length > 0 && <small>{all.length}</small>}{!read && <IconButton icon={Plus} size={15} label={`Add a ${WORD[kind]}`} onClick={() => add()} />}</div>
      {!shut && all.map((s, i) => {
        const letter = byLetter(kind) ? letterOf(s.title) : '', head = letter && letter !== (i ? letterOf(all[i - 1].title) : '') && <h5 className="letter">{letter}</h5>, { className, ...drag } = (!byLetter(kind) && row?.(s, i)) || {}, note = s.rank && s.rank !== 'normal' ? RANKS[s.rank] : (s.tags ?? s.aka)?.[0], news = newsOf(p, s) && <b className="news" title="New to you, or changed since you read it" />, look = cx('row entry', some && !here.has(s.id) && 'away', !read && page === s.id && 'on', className);
        if (read) return <Fragment key={s.id}>{head}<button className={look} onClick={() => openSheet(s.id)}><Badge of={s} size={36} /><span><b>{nameOf(s)}</b>{(s.hook || note) && <small>{s.hook || note}</small>}</span>{news}</button></Fragment>;
        return <Fragment key={s.id}>{head}<button {...drag} className={look} style={peek === s.id ? { anchorName: '--peek' } as CSSProperties : undefined} onClick={() => { hide(); if (p.second) openSheet(s.id); else go({ page: s.id, view: 'page' }); }} onDoubleClick={() => go({ page: s.id, view: 'page' })} onContextMenu={menuFor(s.id)} onPointerDown={hide} onPointerEnter={() => soon(s.id, seen ? 40 : 350)} onPointerLeave={() => soon('', 120)}><Badge of={s} /><span>{nameOf(s)}</span><small>{note}{news}</small></button></Fragment>;
      })}
      {!shut && !all.length && <button className="btn quiet" onClick={() => add(kind === 'note' ? 'What the group is after' : '')}><Plus size={16} />{kind === 'note' ? 'What is the group after?' : kind === 'term' ? 'First word' : `First ${kind}`}</button>}
    </section>;
  })}{seen && <div ref={card} popover="manual" className="menu hover-card" role="tooltip" onPointerEnter={() => clearTimeout(wait.current)} onPointerLeave={() => soon('', 120)}><Glance s={seen} full /></div>}</>;
}
