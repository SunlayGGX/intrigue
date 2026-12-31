// What is true for the whole story, always at hand: characters, locations, the words of the team and side notes. Each opens in place, as many as you like.
import { useEffect, useState, type HTMLAttributes } from 'react';
import { ArrowUpRight, ChevronRight, ImagePlus, Plus } from 'lucide-react';
import { castAt, placesOf } from '../core/cast.ts';
import { coverOf, pinsOf, sheetsOf, type Sheet } from '../core/model.ts';
import { ASK, Appears, Badge, SheetFacts, nameOf, onStage } from './Cast.tsx';
import { useNames } from './Names.tsx';
import { PartsRead } from './Parts.tsx';
import { Prose, Told, useWhys } from './Prose.tsx';
import { menuFor } from './PageMenu.tsx';
import { Lightbox } from './Page.tsx';
import { IconButton, Pic, cx } from './bits.tsx';
import { Field } from './Field.tsx';
import { addFiles, addSheet, digest, edit, go, keep, markSeen, newsOf, now, pickFiles, prefs, useCell, useData, useTexts, useUi } from './store.ts';

const SHELVES: [Sheet['kind'], string][] = [['character', 'Characters'], ['location', 'Locations'], ['term', 'Glossary'], ['note', 'Side notes']];
/** Opens a sheet in place, and brings it into view. */
export function openSheet(id: string) {
  keep('open', [id], true); keep('folded', [now().sheets.get(id)!.kind], false);
  setTimeout(() => document.getElementById(`sheet-${id}`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 60);
}

function Entry({ s, faint, read, row }: { s: Sheet; faint: boolean; read?: boolean; row?: HTMLAttributes<HTMLElement> }) {
  const d = useData(), u = useUi(), p = useCell(prefs), [big, setBig] = useState(''), open = !!p.open?.includes(s.id), cover = coverOf(d, s), pictures = pinsOf(d, s.id).filter((x) => x.file), text = digest(s.id), name = nameOf(s), find = useNames(s.id), whys = useWhys(), toggle = () => keep('open', [s.id], !open); useTexts();
  useEffect(() => { if (!open) return; const t = setTimeout(() => markSeen(s.id), 1500); return () => clearTimeout(t); }, [open, s.at]);
  return <article id={`sheet-${s.id}`} data-page={s.id} className={cx('entry', open && 'open')}>
    <div {...row} className={cx('row', faint && !open && 'away', !read && u.page === s.id && 'on', row?.className)} draggable={!!row && !open} onContextMenu={read ? undefined : menuFor(s.id)}>
      <button className="fold" aria-expanded={open} aria-label={`${open ? 'Close' : 'Open'} ${name}`} onClick={toggle}><ChevronRight size={15} /></button>
      {open && !read ? <><Badge of={s} /><Field of={`${s.id}.title`} className="name" name={s.kind !== 'note'} value={s.title} label={s.kind === 'term' ? 'Word' : `Name of the ${s.kind}`} autoFocus={!s.title} onChange={(v) => edit(s.id, { title: v }, true)} /></> : <button className="name" onClick={toggle}><Badge of={s} /><span>{name}</span></button>}
      <small>{!open && (s.tags ?? s.aka)?.[0]}{newsOf(p, s) && <b className="news" title="New to you, or changed since you read it" />}</small>
      {!read && <IconButton icon={ArrowUpRight} size={15} label={`Open the page of ${name}`} onClick={() => go({ page: s.id, view: 'page' })} />}
    </div>
    {open && <div className="sheet">
      {cover?.file && <button className="look" aria-label={`Look closer at ${name}`} onClick={() => setBig(cover.id)}><Pic file={cover.file} kind={cover.kind} play={cover.kind === 'video'} text={cover.text} /></button>}
      {read ? s.hook && <p className="hook"><Told text={s.hook} of={`${s.id}.hook`} /></p> : <Field of={`${s.id}.hook`} className="hook" self={s.id} lines={!onStage(s)} value={s.hook} label={ASK[s.kind]} onChange={(v) => edit(s.id, { hook: v }, true)} />}
      {s.kind !== 'note' && <SheetFacts s={s} read={read} />}
      {text.text.trim() && <Prose blocks={text.json.content ?? []} data={d} find={find} whys={whys} />}
      <PartsRead id={s.id} data={d} find={find} whys={whys} />
      {pictures.length > 1 && <div className="thumbs">{pictures.filter((x) => x.id !== cover?.id).map((x) => <button key={x.id} aria-label={x.text || 'Look closer'} title={x.text} onClick={() => setBig(x.id)}><Pic thumb file={x.file!} kind={x.kind} text={x.text} /></button>)}</div>}
      {!read && onStage(s) && <Appears id={s.id} />}
      {!read && !cover && s.kind !== 'note' && <button className="btn quiet" onClick={async () => void addFiles(s.id, await pickFiles())}><ImagePlus size={16} />{s.kind === 'character' ? 'Portrait' : 'Pictures'}</button>}
    </div>}
    {big && <Lightbox pins={pictures} at={big} onClose={() => setBig('')} onMove={setBig} />}
  </article>;
}

/** `page`: who is not on it is shown fainter. `read`: nothing can be changed. `row`: what makes the rows draggable. */
export function Shelves({ page, read, row }: { page: string; read?: boolean; row?(s: Sheet, i: number): HTMLAttributes<HTMLElement> }) {
  const d = useData(), u = useUi(), p = useCell(prefs), here = new Set(d.sheets.has(page) ? [] : [...castAt(d, page).filter((x) => x.here).map((x) => x.who.id), ...placesOf(d, page).map((s) => s.id)]);
  return <>{SHELVES.map(([kind, title]) => {
    const all = sheetsOf(d, u.story, kind), shut = !!p.folded?.includes(kind), some = all.some((s) => here.has(s.id)), add = (name?: string) => { keep('folded', [kind], false); openSheet(addSheet(kind, name)); };
    if (read && !all.length) return null;
    return <section key={kind} className="shelf">
      <div className="row head"><button className="fold" aria-expanded={!shut} aria-label={`${shut ? 'Expand' : 'Collapse'} ${title}`} onClick={() => keep('folded', [kind], !shut)}><ChevronRight size={15} /></button><button className="name" onClick={() => keep('folded', [kind], !shut)}><span>{title}</span></button>{all.length > 0 && <small>{all.length}</small>}{!read && <IconButton icon={Plus} size={15} label={`Add a ${kind === 'note' ? 'side note' : kind === 'term' ? 'word' : kind}`} onClick={() => add()} />}</div>
      {!shut && all.map((s, i) => <Entry key={s.id} s={s} read={read} faint={some && !here.has(s.id)} row={row?.(s, i)} />)}
      {!shut && !all.length && <button className="btn quiet" onClick={() => add(kind === 'note' ? 'What the group is after' : '')}><Plus size={16} />{kind === 'note' ? 'What is the group after?' : kind === 'term' ? 'First word' : `First ${kind}`}</button>}
    </section>;
  })}</>;
}
