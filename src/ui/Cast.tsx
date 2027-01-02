// The short answers on top of a page: who is there, where, and why. So that its text does not have to give them.
import { useId, useState, type ReactNode } from 'react';
import { AppWindow, BookA, Check, ChevronDown, FileText, GraduationCap, IdCard, Map as MapIcon, MapPin, Plus, Skull, StickyNote, Trash2, UserPlus, X } from 'lucide-react';
import { castAt, isThere, later, linksOf, placesOf, type There } from '../core/cast.ts';
import { RANKS, coverOf, hasName, itemsOf, insert, linkTo, partsOf, patch, scenesOf, sheetsOf, type ListItem, type Move, type Scene, type Sheet } from '../core/model.ts';
import { LAST, MIDDLE, bare, called, fullName } from '../core/names.ts';
import { many } from '../core/text.ts';
import { IconButton, Item, Menu, Pic, cx } from './bits.tsx';
import { Field } from './Field.tsx';
import { chapterName, titleOf } from './Outline.tsx';
import { Explained, Told, whenLabel } from './Prose.tsx';
import { about, act, digest, doc, edit, go, kindOfPage, link, linkName, openSheet, prefs, remove, rowOf, stamp, typing, useData, useTexts, useUi } from './store.ts';

/** Somebody or some place of the scenes, unlike a word or a note. */
export const onStage = (s: Sheet) => s.kind === 'character' || s.kind === 'location';
export const nameOf = (s: Sheet) => s.title || `Unnamed ${s.kind}`;
/** What the line under the title is for. */
export const ASK: Record<ReturnType<typeof kindOfPage>, string> = { story: 'The whole story in one line', context: 'What happened before, in one line', chapter: 'What happens, in one line', section: 'What happens, in one line', scene: 'What happens, in one line', character: 'Who is it, in one line', location: 'What is this place, in one line', monster: 'What is it, in one line', term: 'What it means', note: 'What everybody should keep in mind' };

/** The face of a character, or the look of a place: its picture, else a letter or a sign on its color. */
export function Badge({ of: s, size = 22 }: { of: Sheet; size?: number }) {
  const c = coverOf(useData(), s);
  return <i className="badge" data-tint={s.tint} style={{ width: size, height: size, fontSize: size * 0.5 }}>{c?.file ? <Pic thumb file={c.file} kind={c.kind} /> : s.kind === 'location' ? <MapPin size={size * 0.62} /> : s.kind === 'monster' ? <Skull size={size * 0.62} /> : s.kind === 'term' ? <BookA size={size * 0.62} /> : s.kind === 'note' ? <StickyNote size={size * 0.62} /> : (s.title.match(/\p{L}|\p{N}/u)?.[0] ?? '?').toUpperCase()}</i>;
}
/** What changes with this page, in a word or two. */
const turn = (x: There, kind: string) => (!x.here ? 'gone' : x.move === 'last' ? (x.before ? 'leaves' : `only ${kind === 'context' ? 'before the story' : `this ${kind}`}`) : x.move === 'in' && !x.before ? 'joins' : '');

/** A sheet at a glance, on top of its menu. `full`: with its subjects, each in two lines. */
export function Glance({ s, full: all }: { s: Sheet; full?: boolean }) {
  const d = useData(), items = itemsOf(d, s.id).filter((f) => f.label), has = s.kind === 'character' ? [] : items.map((f) => f.label), who = s.kind === 'character' ? items.filter((f) => f.detail && !isName(f.label)) : [], full = s.kind === 'character' ? fullName(d, s).forms[0] : '', text = digest(s.id).text.trim(), tags = [s.kind === 'monster' && RANKS[s.rank ?? 'normal'], ...(s.tags ?? [])].filter(Boolean), parts = all || s.kind === 'monster' ? partsOf(d, s.id).filter((x) => digest(x.id).text.trim()) : []; useTexts();
  return <div className="glance"><Badge of={s} size={all ? 84 : 54} /><div><b>{nameOf(s)}</b>{full && full !== s.title && <small>{full}</small>}{!!s.aka?.length && <small>{s.kind === 'term' ? 'Also' : 'Also called'} {s.aka.join(', ')}</small>}{!!s.titles?.length && <small>{s.titles.join(', ')}</small>}{s.quote && <p className="quote">{s.quote}</p>}{s.hook && <p>{s.hook}</p>}{tags.length > 0 && <small>{tags.join(', ')}</small>}{has.length > 0 && <small>Has: {has.join(', ')}</small>}{who.length > 0 && <small>{who.map((f) => `${f.label}: ${f.detail}`).join(', ')}</small>}{text && <p className="more">{text.slice(0, 300)}</p>}{parts.slice(0, 4).map((x) => <p key={x.id} className="more two"><b>{x.title}</b> {digest(x.id).text.trim().slice(0, 200)}</p>)}{parts.length > 4 && <small>And {parts.slice(4).map((x) => x.title).join(', ')}</small>}</div></div>;
}
export const OpenIt = ({ s }: { s: Sheet }) => <>{prefs.value.second && !about.second && <Item icon={AppWindow} onClick={() => openSheet(s.id)}>Show in the second window</Item>}<Item icon={FileText} onClick={() => go({ page: s.id, view: 'page' })}>Open the page</Item></>;

/** Ticks who is on a page, or where it takes place. A new name makes a new sheet. */
function Pick({ id, kind, here, ask }: { id: string; kind: 'character' | 'location'; here: Set<string>; ask: string }) {
  const d = useData(), all = sheetsOf(d, rowOf(d, id)!.story, kind), [name, setName] = useState('');
  return <Menu className={here.size ? 'icon' : 'btn quiet'} label={kind === 'character' ? 'Who is here' : 'Where it takes place'} button={here.size ? <Plus size={16} /> : <>{kind === 'character' ? <UserPlus size={16} /> : <MapPin size={16} />}{ask}</>}>
    <div className="picker">{all.map((s) => { const on = here.has(s.id); return <button type="button" key={s.id} role="checkbox" aria-checked={on} className={cx('item', on && 'on')} onClick={() => link(id, s.id, on ? 'out' : 'in')}><span className="tick">{on && <Check size={13} strokeWidth={3} />}</span><Badge of={s} /><span>{nameOf(s)}</span></button>; })}</div>
    <form className="link-form" onSubmit={(e) => { e.preventDefault(); if (name.trim()) linkName(id, kind, name); setName(''); }}><input spellCheck={false} autoFocus={!all.length} value={name} placeholder={`New ${kind}`} aria-label={`Name of a new ${kind}`} onChange={(e) => setName(e.target.value)} /><button className="btn main" disabled={!name.trim()}>Add</button></form></Menu>;
}

const Fact = ({ name, children }: { name: string; children: ReactNode }) => <><dt>{name}</dt><dd>{children}</dd></>;
/** `read`: only shows, without what is empty; a click opens the sheet beside the story. */
export function Facts({ id, read }: { id: string; read?(sheet: string): void }) {
  const d = useData(), kind = kindOfPage(d, id), p = rowOf(d, id)!; useTexts();
  if (hasName(kind)) return <SheetFacts s={p as Sheet} read={!!read} />;
  if (!['scene', 'section', 'chapter', 'context'].includes(kind)) return null;
  // While reading, a chapter or a section only names who comes or leaves with it: its scenes show the others.
  const scene = kind === 'scene', cast = castAt(d, id).filter((x) => !read || (x.here && (scene || !!x.move))), places = placesOf(d, id), more = read || scene ? [] : later(d, id), why = (p as Scene).why ?? '', learns = (scene ? [p as Scene] : read ? [] : scenesOf(d, id).filter((x) => x.cut !== 'cut')).flatMap((of) => itemsOf(d, of.id).filter((x) => x.label).map((x) => ({ ...x, of }))), said = (x: There) => [turn(x, kind), x.when && (x.when.length ? whenLabel(d, x.when) : 'on some paths')].filter(Boolean).join(', ');
  // Somebody who speaks under two names is asked for once.
  const speak = new Map(scene && !read ? digest(id).who.flatMap((n) => { const s = called(d, p.story, 'character', n); return cast.some((x) => x.here && x.who.id === s) ? [] : [[s ?? bare(n), s ? nameOf(d.sheets.get(s)!) : n.toLowerCase().replace(/(^|[\s-])\p{L}/gu, (c) => c.toUpperCase())]] as const; }) : []);
  const next = (k: Sheet['kind'], word: string) => { const l = more.filter((x) => x.sheet.kind === k); return l.length > 0 && <span className="then">{word}{l.map(({ sheet: s, scene: x }) => <button key={s.id} type="button" className="tag" title={`First in “${titleOf(x)}”`} onClick={() => go({ page: x.id })}>{nameOf(s)}</button>)}</span>; };
  if (read && !cast.length && !places.length && !why && !learns.length) return null;
  return <dl className="facts">
    {(!read || cast.length > 0) && <Fact name="Who">
      {cast.map((x) => { const w = said(x), face = <><Badge of={x.who} />{nameOf(x.who)}{w && <em>{w}</em>}</>, set = (to: Move) => link(id, x.who.id, to);
        return read ? <button key={x.who.id} type="button" className="who" onClick={() => read(x.who.id)}>{face}</button>
          : <Menu key={x.who.id} className={cx('who', !x.here && 'gone')} label={[nameOf(x.who), w].filter(Boolean).join(', ')} button={face}><Glance s={x.who} />
            <Item on={x.here && x.move !== 'last'} hint={x.here && x.move !== 'last' && <Check size={14} />} onClick={() => set('in')}>Here, and stays</Item><Item on={x.move === 'last'} hint={x.move === 'last' && <Check size={14} />} onClick={() => set('last')}>{kind === 'context' ? 'Only before the story' : `Leaves after this ${kind}`}</Item><Item on={!x.here} hint={!x.here && <Check size={14} />} onClick={() => set('out')}>Not here{x.before && ' any more'}</Item><hr /><OpenIt s={x.who} /></Menu>; })}
      {[...speak].map(([k, name]) => <button key={k} type="button" className="who ask" title="Has a line of dialogue here. Click to add." onClick={() => linkName(id, 'character', name)}><Plus size={14} />{name} speaks here</button>)}
      {!read && <Pick id={id} kind="character" here={new Set(cast.filter((x) => x.here).map((x) => x.who.id))} ask="Who is here?" />}{next('character', 'Later')}</Fact>}
    {(!read || places.length > 0) && <Fact name="Where">
      {places.map((s) => { const face = <><Badge of={s} />{nameOf(s)}{!!s.tags?.length && <em>{s.tags.join(', ')}</em>}</>; return read ? <button key={s.id} type="button" className="who" onClick={() => read(s.id)}>{face}</button> : <Menu key={s.id} className="who" label={nameOf(s)} button={face}><Glance s={s} /><Item icon={X} onClick={() => link(id, s.id, 'out')}>Not here</Item><OpenIt s={s} /></Menu>; })}
      {!read && <Pick id={id} kind="location" here={new Set(places.map((s) => s.id))} ask="Where is it?" />}{next('location', 'In its scenes')}</Fact>}
    {scene && (!read || why) && <Fact name="Why">{read ? <Told text={why} of={`${id}.why`} /> : <Field of={`${id}.why`} value={why} label="Why does this scene matter?" onChange={(v) => edit(id, { why: v }, true)} />}</Fact>}
    {scene && (!read || learns.length > 0) && <Fact name="Learns"><Lines of={p as Scene} read={!!read} what="Something else" ask="What does the player learn?" hint="A move, a rule, a secret…" /></Fact>}
    {!scene && learns.length > 0 && <Fact name="Learns"><span className="then">In its scenes{learns.map((x) => <button key={x.id} type="button" className="tag" title={`In “${titleOf(x.of)}”${x.tutorial ? ', with a tutorial' : ''}`} onClick={() => go({ page: x.of.id })}>{x.tutorial && <GraduationCap size={14} />}{x.label}</button>)}</span></Fact>}
  </dl>;
}

/** Tags have no row of their own: a note on one goes with its words. */
export const tagOf = (id: string, as: string, tag: string) => `${id}.${as} ${tag}`;
export function Tags({ id, tags, known, hint, read, as = 'tags' }: { id: string; tags: string[]; as?: 'tags' | 'aka' | 'titles'; /** Offered while typing. */ known: string[]; hint: string; read?: boolean }) {
  const [text, setText] = useState(''), list = useId(), set = (l: string[]) => edit(id, { [as]: l } as { tags: string[] }), add = () => { const l = text.split(',').map((t) => t.trim()).filter((t) => t && !tags.includes(t)); if (l.length) set([...tags, ...l]); setText(''); };
  const word = (t: string) => <Told text={t} of={tagOf(id, as, t)} bare apart />, told = <Explained of={tags.map((t) => tagOf(id, as, t))} />;
  if (read) return <div className="tags">{tags.map((t) => <span key={t} className="tag">{word(t)}</span>)}{told}</div>;
  return <div className="tags">{tags.map((t) => <span key={t} className="tag">{word(t)}<button type="button" aria-label={`Remove ${t}`} onClick={() => set(tags.filter((x) => x !== t))}><X size={12} /></button></span>)}<input spellCheck={as !== 'aka'} value={text} list={list} placeholder={tags.length ? 'Add' : hint} aria-label={{ aka: 'Add another name', titles: 'Add a title', tags: 'Add a tag' }[as]} onChange={(e) => setText(e.target.value)} onBlur={add} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); add(); } }} /><datalist id={list}>{[...new Set(known)].filter((t) => !tags.includes(t)).sort().map((t) => <option key={t} value={t} />)}</datalist>{told}</div>;
}
/** What can be known of a character in a word or two, and an example of it. */
const TRAITS: [label: string, hint: string][] = [[MIDDLE, 'Rarely used'], [LAST, 'Family name'], ['Age', '34'], ['Birthday', 'First day of winter'], ['Gender', 'Woman, man…'], ['Race', 'Human, elf…'], ['Origin', 'The valley'], ['Occupation', 'Mechanic'], ['Height', '1.70 m'], ['Weight', '65 kg'], ['Build', 'Thin, broad shoulders…'], ['Measurements', 'Chest, waist, shoes…'], ['Eyes', 'Green'], ['Hair', 'Black, in a bun'], ['Skin', 'Tanned, a scar…']];
/** Their order, and the last one: more is a detail of somebody's own. The names came later, in front of the age, which has always been 1. */
const place = (i: number) => i - 1, PLACES = place(TRAITS.length - 1), isName = (label: string) => label === MIDDLE || label === LAST;
/** Who a character is on paper: a small box for each thing that is known, and none for the others. */
function Traits({ s, read }: { s: Sheet; read?: boolean }) {
  const d = useData(), list = itemsOf(d, s.id), [last, setLast] = useState({ id: '', other: false }), say = (x: ListItem, c: Partial<ListItem>) => typing(() => { patch(doc, 'items', x.id, c); patch(doc, 'sheets', s.id, stamp()); });
  const add = (label: string, ord: number) => setLast({ id: act(() => insert(doc, 'items', { story: s.story, on: s.id, label, detail: '', ord })), other: !label }), into = (id: string) => document.getElementById(`t${id}`)?.querySelector<HTMLElement>('.known')?.focus();
  if (read) return <div className="traits">{list.filter((x) => x.detail).map((x) => <div key={x.id} className="trait"><small><Told text={x.label} of={`${x.id}.label`} bare /></small><Told text={x.detail} of={`${x.id}.detail`} bare={isName(x.label)} /></div>)}</div>;
  return <div className="traits">{list.map((x) => <div key={x.id} id={`t${x.id}`} className="trait">
    {x.ord > PLACES ? <Field of={`${x.id}.label`} className="label" value={x.label} label="What is it?" autoFocus={last.id === x.id && last.other} onChange={(label) => say(x, { label })} onEnter={() => into(x.id)} /> : <small>{x.label}</small>}
    <Field of={`${x.id}.detail`} className="known" name={isName(x.label)} value={x.detail} label={x.label || 'Answer'} placeholder={TRAITS.find(([t]) => t === x.label)?.[1] ?? '…'} autoFocus={last.id === x.id && !last.other} onChange={(detail) => say(x, { detail })} />
    {!x.detail && <IconButton icon={X} size={13} label={`Remove ${x.label || 'this detail'}`} onClick={() => remove('items', x.id)} />}</div>)}
    <Menu className={list.length ? 'icon' : 'btn quiet'} label="Add to the identity" button={list.length ? <Plus size={16} /> : <><IdCard size={16} />Last name, age, race…</>}>{TRAITS.map(([t], i) => !list.some((x) => x.label === t) && <Item key={t} onClick={() => add(t, place(i))}>{t}</Item>)}<hr /><Item icon={Plus} onClick={() => add('', Math.max(PLACES, ...list.map((x) => x.ord)) + 1)}>Something else</Item></Menu></div>;
}
const BEASTS = ['Beast', 'Undead', 'Demon', 'Dragon', 'Spirit', 'Elemental', 'Insect', 'Plant', 'Machine', 'Humanoid'], TYPES = ['Safe area', 'Town', 'Dungeon', 'Wilderness', 'Hub', 'Boss arena', 'Secret area', 'Interior'];
/** What a character would say, their titles, other names and identity. The forms of a word. Of a monster: how dangerous it is and what kind. Of a location: what kind of place it is, and what has to be found there. */
export function SheetFacts({ s, read }: { s: Sheet; read?: boolean }) {
  const d = useData();
  if (s.kind === 'character') return <>
    {read ? s.quote && <p className="quote"><Told text={s.quote} of={`${s.id}.quote`} /></p> : <Field of={`${s.id}.quote`} className="quote" self={s.id} lines value={s.quote ?? ''} label="Something only this character would say" onChange={(v) => edit(s.id, { quote: v }, true)} />}
    {(!read || !!s.titles?.length || !!s.aka?.length || itemsOf(d, s.id).some((x) => x.detail)) && <dl className="facts">
      {(!read || !!s.titles?.length) && <Fact name="Titles"><Tags id={s.id} as="titles" read={read} tags={s.titles ?? []} known={[]} hint="Captain, keeper of the line…" /></Fact>}
      {(!read || !!s.aka?.length) && <Fact name="Also called"><Tags id={s.id} as="aka" read={read} tags={s.aka ?? []} known={[]} hint="Pseudonym, nickname…" /></Fact>}
      {(!read || itemsOf(d, s.id).some((x) => x.detail)) && <Fact name="Identity"><Traits s={s} read={read} /></Fact>}</dl>}</>;
  if (s.kind === 'term') return read && !s.aka?.length ? null : <dl className="facts"><Fact name="Other forms"><Tags id={s.id} as="aka" read={read} tags={s.aka ?? []} known={[]} hint="Plural, short form…" /></Fact></dl>;
  if (s.kind === 'monster') { const rank = s.rank ?? 'normal'; return <dl className="facts">
    <Fact name="Rank">{read ? <span className="tag">{RANKS[rank]}</span> : <Menu label="Rank" button={<>{RANKS[rank]}<ChevronDown size={14} /></>}>{(Object.keys(RANKS) as (keyof typeof RANKS)[]).map((r) => <Item key={r} on={r === rank} hint={r === rank && <Check size={14} />} onClick={() => edit(s.id, { rank: r })}>{RANKS[r]}</Item>)}</Menu>}</Fact>
    {(!read || !!s.tags?.length) && <Fact name="Type"><Tags id={s.id} read={read} tags={s.tags ?? []} known={[...BEASTS, ...sheetsOf(d, s.story, 'monster').flatMap((x) => x.tags ?? [])]} hint="Beast, undead, machine…" /></Fact>}
    {(!read || !!s.aka?.length) && <Fact name="Also called"><Tags id={s.id} as="aka" read={read} tags={s.aka ?? []} known={[]} hint="Plural, nickname…" /></Fact>}
  </dl>; }
  return <dl className="facts">
    {(!read || !!s.tags?.length) && <Fact name="Type"><Tags id={s.id} read={read} tags={s.tags ?? []} known={[...TYPES, ...sheetsOf(d, s.story, 'location').flatMap((x) => x.tags ?? [])]} hint="Town, dungeon, safe area…" /></Fact>}
    {(!read || itemsOf(d, s.id).some((x) => x.label)) && <Fact name="Facilities"><Lines of={s} read={read} what="Facility" ask="What has to be found there?" hint="Shop, save point, way out…" /></Fact>}
  </dl>;
}
/** What has to be found in a location, or what the player learns in a scene: a line for each. Enter makes the next one. */
function Lines({ of: p, read, what, ask, hint }: { of: Sheet | Scene; read?: boolean; what: string; ask: string; hint: string }) {
  const d = useData(), list = itemsOf(d, p.id), scene = d.scenes.has(p.id), [last, setLast] = useState('');
  const add = () => setLast(act(() => insert(doc, 'items', { story: p.story, on: p.id, label: '', detail: '', ord: (list.at(-1)?.ord ?? 0) + 1 }))), say = (x: ListItem, c: Partial<ListItem>, typed = true) => (typed ? typing : act)(() => { patch(doc, 'items', x.id, c); patch(doc, scene ? 'scenes' : 'sheets', p.id, stamp()); });
  if (read) return <ul className="has">{list.filter((x) => x.label).map((x) => <li key={x.id}><b><Told text={x.label} of={`${x.id}.label`} /></b>{x.detail && <span><Told text={x.detail} of={`${x.id}.detail`} /></span>}{x.tutorial && <span className="taught"><GraduationCap size={15} />Tutorial</span>}</li>)}</ul>;
  return <div className={cx('has', scene && 'learn')}>{list.map((x) => <div key={x.id}><Field of={`${x.id}.label`} autoFocus={x.id === last} value={x.label} label={what} placeholder={hint} onChange={(v) => say(x, { label: v })} onEnter={() => x.label && add()} />
    {scene ? <label className="check effect" title="Does a tutorial teach it?"><input type="checkbox" checked={!!x.tutorial} onChange={(e) => say(x, { tutorial: e.target.checked }, false)} />Tutorial</label> : <Field of={`${x.id}.detail`} value={x.detail} label="Detail" className="effect" onChange={(v) => say(x, { detail: v })} onEnter={() => x.label && add()} />}
    <IconButton icon={Trash2} size={14} label={`Remove ${x.label || 'this line'}`} onClick={() => remove('items', x.id)} /></div>)}<button type="button" className="btn quiet" onClick={add}><Plus size={16} />{list.length ? what : ask}</button></div>;
}

/** Where a character or a location shows up in the story. */
export function Appears({ id }: { id: string }) {
  const d = useData(), u = useUi(), s = d.sheets.get(id)!, person = s.kind === 'character', all = scenesOf(d, s.story).filter((x) => x.cut !== 'cut'), n = all.filter((x) => isThere(d, id, x.id)).length, says = linksOf(d, s);
  const word = (page: string, move: Move) => (!person ? '' : move === 'in' ? 'Joins in ' : move === 'out' ? 'Gone from ' : castAt(d, page).find((x) => x.who.id === id)?.before ? 'Last in ' : 'Only in ');
  return <div className="appears"><p className="hint">{says.length ? `In ${n} of ${many(all.length, 'scene')}` : `In no scene yet. Open a scene, a section or a chapter and add it under “${person ? 'Who' : 'Where'}”.`}</p>
    {says.length > 0 && <div className="tags">{says.map((p) => <button key={p.id} type="button" className="tag" onClick={() => go({ page: p.id })}>{word(p.id, p[linkTo(id)]!)}{d.chapters.has(p.id) ? chapterName(d, p) : titleOf(p)}</button>)}</div>}
    {n > 0 && !(u.view === 'map' && u.page === id) && <button type="button" className="btn quiet" onClick={() => go({ page: id, view: 'map' })}><MapIcon size={16} />Show on the map</button>}</div>;
}

/** Faces and place on the picture of a card of the map. */
export function OnCard({ id }: { id: string }) {
  const d = useData(), cast = castAt(d, id).filter((x) => x.here), [place] = placesOf(d, id), most = place ? 4 : 7;
  if (!cast.length && !place) return null;
  return <div className="on-card">{cast.slice(0, most).map((x) => <span key={x.who.id} title={[nameOf(x.who), turn(x, 'scene')].filter(Boolean).join(', ')}><Badge of={x.who} /></span>)}{cast.length > most && <b className="flag">+{cast.length - most}</b>}{place && <span className="flag at" title={nameOf(place)}><MapPin size={11} /><span>{nameOf(place)}</span></span>}</div>;
}
