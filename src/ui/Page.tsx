// One page of the story, to write and to read: a scene, a section, a chapter, or the story itself.
import { useEffect, useState, type DragEvent } from 'react';
import { ArrowLeft, ArrowRight, CornerUpLeft, ImagePlus, LayoutDashboard, MessageSquare, Plus, Scissors, Split, Star, Tent, Trash2 } from 'lucide-react';
import { chapterNumber, chapterOf, chaptersOf, commentsOn, contextOf, coverOf, hasName, isLive, optionsOf, patch, pinsOf, scenesIn, scenesOf, sectionsIn, sheetsOf, whysOn, type Pin, type Scene, type Sheet } from '../core/model.ts';
import { minutesLabel } from '../core/text.ts';
import { ASK, Appears, Facts, nameOf, tagOf } from './Cast.tsx';
import { Editor } from './Editor.tsx';
import { Parts } from './Parts.tsx';
import { Inspirations } from './Inspiration.tsx';
import { IconButton, Pic, cx, ratio } from './bits.tsx';
import { Field } from './Field.tsx';
import { Bead, chapterName, titleOf } from './Outline.tsx';
import { holds, menuFor } from './PageMenu.tsx';
import { Explained, Told, whenLabel } from './Prose.tsx';
import { WORD } from './Shelves.tsx';
import { Proposed, SuggestButton } from './Suggest.tsx';
import { Choice, comment, removed } from './Side.tsx';
import { act, addChapter, addContext, addFiles, addScene, addSection, bodyFor, doc, edit, go, kindOfPage, markSeen, minutesFor, pickFiles, remove, rowOf, tableOf, useData, useNight, useTexts, useUi } from './store.ts';
import { newId } from '../core/model.ts';

/** Pictures in rows of even height, whatever their shapes. */
export function Gallery({ pins, onOpen, height = 190, actions }: { pins: Pin[]; onOpen(p: Pin): void; height?: number; actions?(p: Pin): React.ReactNode }) {
  return <div className="gallery">{pins.map((p) => <figure key={p.id} style={{ flexGrow: ratio(p), flexBasis: ratio(p) * height, maxWidth: ratio(p) * height * 1.7 }}>
    <button aria-label={p.text || 'Look closer'} style={{ aspectRatio: ratio(p) }} onClick={() => onOpen(p)}><Pic thumb={p.kind === 'image'} play={p.kind === 'video'} file={p.file!} kind={p.kind} text={p.text} /></button>{actions && <div className="float">{actions(p)}</div>}{p.text && <figcaption><Told text={p.text} of={`${p.id}.text`} /></figcaption>}</figure>)}</div>;
}
/** One picture over everything, with arrows to the others. */
export function Lightbox({ pins, at, onClose, onMove }: { pins: Pin[]; at: string; onClose(): void; onMove(id: string): void }) {
  const i = Math.max(0, pins.findIndex((p) => p.id === at)), p = pins[i], step = (n: number) => onMove(pins[(i + n + pins.length) % pins.length].id);
  useNight(true);
  useEffect(() => { const f = (e: KeyboardEvent) => { if (e.key === 'ArrowRight') step(1); else if (e.key === 'ArrowLeft') step(-1); else if (e.key === 'Escape') onClose(); else return; e.preventDefault(); e.stopPropagation(); }; window.addEventListener('keydown', f, true); return () => window.removeEventListener('keydown', f, true); });
  if (!p) return null;
  return <div className="lightbox" role="dialog" aria-label={p.text || 'Picture'} onClick={(e) => { if (!(e.target as HTMLElement).closest('.pic, button')) onClose(); }}><Pic file={p.file!} kind={p.kind} text={p.text} />{p.text && <p><Told text={p.text} of={`${p.id}.text`} /></p>}{pins.length > 1 && <><IconButton className="prev" icon={ArrowLeft} label="Previous" onClick={() => step(-1)} /><IconButton className="next" icon={ArrowRight} label="Next" onClick={() => step(1)} /></>}</div>;
}

export function Page() {
  const d = useData(), u = useUi(), id = isLive(d, u.page) ? u.page : u.story, row = rowOf(d, id), kind = kindOfPage(d, id), body = bodyFor(id), [big, setBig] = useState(''), [over, setOver] = useState(false); useTexts();
  useEffect(() => { const t = setTimeout(() => markSeen(id), 1500); return () => clearTimeout(t); }, [id, row?.at]);
  useEffect(() => { document.querySelector('.page-scroll')?.scrollTo(0, 0); }, [id]);
  if (!row || !body) return null;
  const s = row as Scene, sheet = d.sheets.get(id), all = sheet ? sheetsOf(d, row.story, sheet.kind) : scenesOf(d, row.story), back = sheet && u.from && (!u.from.page || isLive(d, u.from.page)) ? u.from : undefined, n = all.findIndex((x) => x.id === id), section = kind === 'scene' ? d.sections.get(s.section) : kind === 'section' ? d.sections.get(id) : undefined, chapter = chapterOf(d, id), cover = coverOf(d, row), pins = pinsOf(d, id), pictures = pins.filter((p) => p.kind !== 'note'), pole = s.pole ? d.poles.get(s.pole) : undefined;
  const whys = whysOn(d, id), open = commentsOn(d, id).filter((c) => !c.done && !c.re), inside = kind === 'section' ? scenesIn(d, id) : [], parts = kind === 'story' ? [...contextOf(d, id), ...sectionsIn(d, id), ...chaptersOf(d, id)] : kind === 'chapter' ? sectionsIn(d, row.story, id) : [];
  const write = { focus: u.focus, onPick: (r: string) => go({ focus: r, side: true, tab: d.comments.get(r)?.why ? 'notes' : 'comments' }), onRemark: (r: string, quote: string) => comment({ on: id, id: r, quote }) };
  const drop = (e: DragEvent) => { setOver(false); if (e.dataTransfer.files.length && !e.defaultPrevented) { e.preventDefault(); void addFiles(id, e.dataTransfer.files); } };
  return <div className="page-scroll" data-page={id} data-tint={section?.tint} onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setOver(true); } }} onDragLeave={(e) => { if (e.currentTarget === e.target) setOver(false); }} onDrop={drop}>
    <style>{open.map((c) => `[data-remark="${CSS.escape(c.id)}"]`).join() + (open.length ? '{ background: var(--thread-soft); border-radius: 3px; cursor: pointer; }' : '') + (whys.length ? whys.map((c) => `[data-remark="${CSS.escape(c.id)}"]`).join() + '{ background: var(--told); border-radius: 3px; cursor: pointer; }' : '') + (u.focus ? `[data-remark="${CSS.escape(u.focus)}"] { box-shadow: 0 0 0 2px var(--wait); }` : '')}</style>
    <article className="page" key={id}>
      {cover?.file && <button className={cx('hero', (kind === 'character' || (kind === 'monster' && ratio(cover) < 1)) && 'portrait')} aria-label="Look closer" onClick={() => setBig(cover.id)}><Pic file={cover.file} kind={cover.kind} play={cover.kind === 'video'} text={cover.text} /></button>}
      <nav className="crumbs">{back && <button onClick={() => go(back)}><CornerUpLeft size={15} /><span>Back to {back.view === 'page' ? titleOf(rowOf(d, back.page || u.story)!) : `the ${back.view}`}</span></button>}{chapter && (chapter.id === id ? <span>{chapterNumber(d, chapter)}</span> : <button onClick={() => go({ page: chapter.id })}>{chapterName(d, chapter)}</button>)}{section && kind === 'scene' && <button onClick={() => go({ page: section.id })}><i className="dot" />{section.title || 'Untitled section'}</button>}{kind === 'section' && <span><i className="dot" />Section</span>}{kind === 'story' && <span>Story</span>}{sheet && <span>{{ character: 'Character', location: 'Location', monster: 'Bestiary', term: 'Glossary', note: 'Side note' }[kind as 'note']}</span>}
        {(kind === 'scene' || (sheet && all.length > 1)) && <span className="nth"><IconButton icon={ArrowLeft} size={15} label={`Previous ${sheet ? WORD[sheet.kind] : 'scene'}`} disabled={n < 1} onClick={() => go({ page: all[n - 1].id })} />{n + 1} of {all.length}<IconButton icon={ArrowRight} size={15} label={`Next ${sheet ? WORD[sheet.kind] : 'scene'}`} disabled={n >= all.length - 1} onClick={() => go({ page: all[n + 1].id })} /></span>}<SuggestButton id={id} /><small>{minutesLabel(kind === 'story' || kind === 'chapter' || kind === 'section' ? scenesOf(d, id).reduce((m, x) => m + minutesFor(d, x), 0) : minutesFor(d, row))} to read</small></nav>
      <Field of={`${id}.title`} className="title" name={hasName(kind)} value={row.title} label={kind === 'term' ? 'Word' : sheet ? `Name of the ${kind}` : kind === 'context' ? 'Before the story' : `Title of the ${kind}`} autoFocus={!row.title} onChange={(v) => edit(id, { title: v }, true)} />
      <Proposed id={id} field="title" />
      <Field of={`${id}.hook`} className="hook" value={row.hook} lines={kind === 'note' || kind === 'term'} self={id} label={ASK[kind]} onChange={(v) => edit(id, { hook: v }, true)} />
      <Proposed id={id} field="hook" />
      <Facts id={id} />
      {kind === 'scene' && <div className="chips"><button className="tag" onClick={() => go({ side: true, tab: 'about' })}><Bead scene={s} />{s.kind === 'gap' ? 'Gap' : s.kind === 'ending' ? 'Ending' : s.need === 'must' ? 'Mandatory' : 'Optional'}</button>{pole && !pole.gone && <span className="tag"><Tent size={13} />{pole.name}</span>}{s.cut !== 'keep' && <span className="tag"><Scissors size={13} />{s.cut === 'cut' ? 'Cut' : 'Can be cut'}</span>}{s.onlyIf.length > 0 && <span className="tag"><Split size={13} />{whenLabel(d, s.onlyIf)}</span>}{s.tags.map((t) => <span className="tag" key={t}><Told text={t} of={tagOf(id, 'tags', t)} bare apart /></span>)}<Explained of={s.tags.map((t) => tagOf(id, 'tags', t))} /></div>}
      {kind === 'character' || kind === 'monster' ? <Parts key={id} id={id} {...write} /> : <Editor key={id} id={id} body={body} {...write} hint={{ location: 'What it looks like, what happens there. Drop pictures here.', term: 'Where it comes from, how people use it. Drop pictures here.', note: 'Anything that is worth more than a line.', context: 'The world, the group, and what went wrong before the first scene. Drop pictures here.' }[kind as 'note']} />}
      {kind === 'scene' && (s.kind === 'ending' && !optionsOf(d, id).length ? null : <section className="block"><h2>Player choice</h2><Choice scene={s} /></section>)}
      {(kind === 'character' || kind === 'location') && <section className="block"><h2>In the story</h2><Appears id={id} /></section>}
      <section className="block"><h2>Moodboard<span className="line"><IconButton icon={ImagePlus} label="Add pictures or videos" onClick={async () => void addFiles(id, await pickFiles())} /><IconButton icon={LayoutDashboard} label="Open the board" onClick={() => go({ panel: 'board' })} /></span></h2>
        {pictures.length ? <Gallery pins={pictures} onOpen={(p) => setBig(p.id)} actions={(p) => <><IconButton icon={Star} size={15} on={cover?.id === p.id} label="Use as the cover" onClick={() => act(() => patch(doc, tableOf(id)!, id, { cover: p.id } as never))} /><IconButton icon={MessageSquare} size={15} label="Comment this picture" onClick={() => comment({ on: id, id: newId(), quote: '', pin: p.id })} /><IconButton icon={Trash2} size={15} label="Remove from the board" onClick={() => { remove('pins', p.id); removed('Picture'); }} /></>} />
          : <button className="drop" onClick={async () => void addFiles(id, await pickFiles())}><ImagePlus size={22} strokeWidth={1.5} />Drop or pick pictures and videos. The first one becomes the cover.</button>}</section>
      <section className="block"><h2>Inspiration</h2><Inspirations key={id} id={id} /></section>
      {kind === 'section' && <section className="block"><h2>Scenes</h2><div className="scene-list">{inside.map((x) => { const c = coverOf(d, x); return <button key={x.id} className={cx(x.cut === 'cut' && 'cut')} onContextMenu={menuFor(x.id)} onClick={() => go({ page: x.id })}>{c?.file ? <Pic thumb file={c.file} kind={c.kind} /> : <span className="pic none" />}<span><b><Bead scene={x} />{titleOf(x)}</b><small>{x.hook}</small></span></button>; })}</div><button className="btn quiet" onClick={() => go({ page: addScene(id, inside.length) })}><Plus size={16} />Scene</button></section>}
      {(kind === 'story' || kind === 'chapter') && <section className="block"><h2>{chaptersOf(d, id).length ? 'Chapters' : 'Sections'}</h2><div className="scene-list">{parts.map((x) => { const c = coverOf(d, x), part = d.chapters.get(x.id); return <button key={x.id} data-tint={'tint' in x ? x.tint : undefined} onContextMenu={menuFor(x.id)} onClick={() => go({ page: x.id })}>{c?.file ? <Pic thumb file={c.file} kind={c.kind} /> : <span className="pic none" />}<span><b>{part ? chapterName(d, part) : x.title || 'Untitled section'}</b><small>{[x.hook, !part?.before && holds(d, x.id)].filter(Boolean).join(' · ')}</small></span></button>; })}</div>{kind === 'story' && !contextOf(d, id).length && <button className="btn quiet" onClick={() => go({ page: addContext(id) })}><Plus size={16} />Before the story</button>}{kind === 'story' && <button className="btn quiet" onClick={() => go({ page: addChapter(id) })}><Plus size={16} />Chapter</button>}<button className="btn quiet" onClick={() => go({ page: addSection(row.story, chapter?.id) })}><Plus size={16} />Section</button></section>}
      {(kind === 'scene' || kind === 'context' || sheet) && n < all.length - 1 && <button className="onward" onClick={() => go({ page: all[n + 1].id })}><small>{kind === 'context' ? 'The story starts' : 'Next'}</small><b>{sheet ? nameOf(all[n + 1] as Sheet) : titleOf(all[n + 1])}</b><ArrowRight size={18} /></button>}
    </article>
    {over && <div className="drop-here">Drop on the text to place it there, or here for the moodboard</div>}
    {big && <Lightbox pins={pictures} at={big} onClose={() => setBig('')} onMove={setBig} />}
  </div>;
}
