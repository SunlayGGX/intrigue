// The panel on the right: what a page is, the notes left on it, and what people say about it.
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowUpRight, Check, ChevronDown, CornerDownRight, ImagePlus, LayoutDashboard, Plus, RotateCcw, Split, StickyNote, Tent, Trash2, X } from 'lucide-react';
import { WHY_KEY } from '../core/keys.ts';
import { JOBS, commentsOn, coverOf, insert, isLive, optionsOf, patch, pinsOf, polesOf, scenesOf, whysAt, whysOn, type Comment, type Job, type Pin, type Scene, type Section } from '../core/model.ts';
import { Face, IconButton, Item, Menu, Pic, Segments, ago, cx } from './bits.tsx';
import { Field } from './Field.tsx';
import { ASK, Appears, Facts, Tags } from './Cast.tsx';
import { Chats, chats } from './Chats.tsx';
import { OptionPicker } from './Editor.tsx';
import { titleOf } from './Outline.tsx';
import { Told, whenLabel } from './Prose.tsx';
import { Cell, act, addFiles, addScene, digest, doc, edit, erase, go, kindOfPage, me, now, pickFiles, prefs, remove, removeWhy, rowOf, setOnlyIf, stamp, toast, typing, useCell, useData, useTexts, useUi, type Tab } from './store.ts';

/** Words picked in the text, waiting for a comment. */
export const draft = new Cell<{ on: string; id: string; quote: string; pin?: string } | null>(null);
export const comment = (d: { on: string; id: string; quote: string; pin?: string }) => { draft.set(d); go({ side: true, tab: 'comments' }); };
export const removed = (what: string) => toast(`${what} deleted.`, false, true);

const Row = ({ name, children, hint }: { name: string; children: ReactNode; hint?: string }) => <div className="prop"><h4 title={hint}>{name}</h4>{children}</div>;
export const HEATS = ['Calm', 'Uneasy', 'Rising', 'Tense', 'Peak'];

export function setPole(scene: string, pole: string | undefined) {
  act(() => { if (pole) for (const s of now().scenes.values()) if (s.pole === pole && s.id !== scene) patch(doc, 'scenes', s.id, { pole: undefined }); patch(doc, 'scenes', scene, { pole, ...stamp() }); });
}
const Heat = ({ scene: s }: { scene: Scene }) => <div className="heat" role="radiogroup" aria-label="Tension">{HEATS.map((name, i) => <button key={name} type="button" role="radio" aria-checked={s.heat === i + 1} aria-label={name} title={name} className={cx(i < s.heat && 'on')} style={{ height: 10 + i * 5 }} onClick={() => edit(s.id, { heat: i + 1 })} />)}<span>{HEATS[s.heat - 1]}</span></div>;

/** The question put to the player, its answers, and where each one leads. */
export function Choice({ scene: s }: { scene: Scene }) {
  const d = useData(), options = optionsOf(d, s.id), scenes = scenesOf(d, s.story);
  const add = () => { const id = act(() => insert(doc, 'options', { story: s.story, scene: s.id, label: '', effect: '', ord: (options.at(-1)?.ord ?? 0) + 1 })); setTimeout(() => document.getElementById(`o${id}`)?.querySelector<HTMLElement>('.field')?.focus()); };
  if (!options.length && !s.ask) return <button type="button" className="btn quiet" onClick={() => { add(); if (options.length === 0) add(); }}><Split size={16} />Let the player choose here</button>;
  return <div className="choice"><Field of={`${s.id}.ask`} value={s.ask ?? ''} label="What does the player decide?" className="ask" onChange={(v) => edit(s.id, { ask: v }, true)} />
    {options.map((o, i) => {
      const leads = scenes.filter((x) => x.onlyIf.includes(o.id)), felt = scenes.filter((x) => !leads.includes(x) && digest(x.id).options.includes(o.id));
      return <div className="answer" key={o.id} id={`o${o.id}`}><b>{'ABCDEFGHIJ'[i] ?? '•'}</b><div>
        <Field of={`${o.id}.label`} value={o.label} label="Answer" onChange={(v) => typing(() => patch(doc, 'options', o.id, { label: v }))} /><Field of={`${o.id}.effect`} value={o.effect} label="What it changes" className="effect" onChange={(v) => typing(() => patch(doc, 'options', o.id, { effect: v }))} />
        <div className="leads">{leads.map((x) => <button type="button" key={x.id} className="tag link" title="Plays only after this answer" onClick={() => go({ page: x.id })}><CornerDownRight size={12} />{titleOf(x)}</button>)}{felt.map((x) => <button type="button" key={x.id} className="tag link" title="A passage of this scene depends on it" onClick={() => go({ page: x.id })}><Split size={12} />{titleOf(x)}</button>)}
          <Menu className="tag link" button={<><Plus size={12} />Leads to</>} label="Scenes that play only after this answer">{scenes.filter((x) => x.id !== s.id && !leads.includes(x)).map((x) => <Item key={x.id} onClick={() => setOnlyIf(x.id, o.id, true)}>{titleOf(x)}</Item>)}<hr /><Item icon={Plus} onClick={() => { const at = scenes.filter((x) => x.section === s.section); go({ page: addScene(s.section, at.indexOf(s) + 1 + leads.length, { onlyIf: [o.id] }) }); }}>A new scene</Item></Menu></div>
      </div><IconButton icon={Trash2} size={15} label="Remove this answer" onClick={() => { remove('options', o.id); removed('Answer'); }} /></div>;
    })}
    <button type="button" className="btn quiet" onClick={add}><Plus size={16} />Answer</button></div>;
}

function About({ id }: { id: string }) {
  const d = useData(), u = useUi(), row = rowOf(d, id)!, kind = kindOfPage(d, id), s = row as Scene; useTexts();
  const cover = coverOf(d, row), poles = polesOf(d, row.story), first = digest(id).text.slice(0, 260), lone = u.view !== 'page';
  return <div className="about" key={id} data-page={id}>
    {lone && <div className="peek">{cover?.file && <Pic thumb file={cover.file} kind={cover.kind} onClick={() => go({ view: 'page' })} />}
      <Field of={`${id}.title`} value={row.title} label="Title" className="title" name={kind === 'character' || kind === 'location' || kind === 'term'} autoFocus={!row.title && kind !== 'story'} onChange={(v) => edit(id, { title: v }, true)} /><Field of={`${id}.hook`} value={row.hook} lines={kind === 'note' || kind === 'term'} label={ASK[kind]} self={id} className="hook" onChange={(v) => edit(id, { hook: v }, true)} />
      {first && <p className="first">{first}{first.length === 260 && '…'}</p>}<button className="btn" onClick={() => go({ view: 'page' })}>Open the page<ArrowUpRight size={16} /></button></div>}
    {lone && <Facts id={id} />}
    {lone && (kind === 'character' || kind === 'location') && <Row name="In the story"><Appears id={id} /></Row>}
    {kind === 'scene' && <>
      <Row name="Kind"><Segments label="Kind" value={s.kind} options={[{ id: 'scene', name: 'Scene' }, { id: 'gap', name: 'Gap', hint: 'Something has to happen here, but what?' }, { id: 'ending', name: 'Ending', hint: 'The story stops here' }]} onChange={(v) => edit(id, { kind: v })} /></Row>
      <Row name="For the player"><Segments label="For the player" value={s.need} options={[{ id: 'must', name: 'Mandatory' }, { id: 'optional', name: 'Optional' }]} onChange={(v) => edit(id, { need: v })} /></Row>
      <Row name="If time runs out"><Segments label="If time runs out" value={s.cut} options={[{ id: 'keep', name: 'Keep' }, { id: 'maybe', name: 'Can be cut' }, { id: 'cut', name: 'Cut', hint: 'Out of the story, but not lost' }]} onChange={(v) => edit(id, { cut: v })} /></Row>
      <Row name="Tentpole"><Menu className="pick wide" button={<><Tent size={15} />{poles.find((p) => p.id === s.pole)?.name ?? 'None'}<ChevronDown size={14} /></>} label="Tentpole">{poles.map((p) => { const by = [...d.scenes.values()].find((x) => x.pole === p.id && !x.gone && x.id !== id); return <Item key={p.id} on={p.id === s.pole} hint={by ? titleOf(by) : undefined} onClick={() => setPole(id, p.id)}>{p.name}</Item>; })}<hr /><Item onClick={() => setPole(id, undefined)}>None</Item><Item onClick={() => go({ panel: 'poles' })}>Edit the tentpoles…</Item></Menu></Row>
      <Row name="Tension"><Heat scene={s} /></Row>
      <Row name="Plays"><Menu className="pick wide" button={<><Split size={15} />{whenLabel(d, s.onlyIf)}<ChevronDown size={14} /></>} label="When this scene plays"><OptionPicker not={id} value={s.onlyIf} onToggle={(o, on) => setOnlyIf(id, o, on)} /></Menu></Row>
      <Row name="Tags"><Tags id={id} tags={s.tags} known={[...d.scenes.values()].filter((x) => x.story === s.story && !x.gone).flatMap((x) => x.tags)} hint="Props, themes, anything" /></Row>
      {lone && s.kind !== 'ending' && <Row name="Player choice"><Choice scene={s} /></Row>}
    </>}
    {'tint' in row && <Row name={kind === 'section' ? 'Paper' : 'Color'}><div className="tints" role="radiogroup" aria-label={`Color of the ${kind}`}>{['Blue', 'Pink', 'Yellow', 'Green', 'Goldenrod', 'Buff', 'Salmon', 'Cherry'].map((n, i) => <button key={n} type="button" role="radio" data-tint={i} aria-label={n} title={n} aria-checked={(row as Section).tint === i} onClick={() => edit(id, { tint: i })}>{(row as Section).tint === i && <Check size={14} />}</button>)}</div></Row>}
    {kind === 'story' && <Row name="Structure"><button className="pick wide" onClick={() => go({ panel: 'poles' })}><Tent size={15} />{poles.length} tentpoles</button></Row>}
    <footer>{row.at ? <small>Last change {ago(row.at)}{row.by && ` by ${row.by}`}</small> : null}<IconButton icon={Trash2} size={16} label={`Delete the ${kind}${kind === 'story' || kind === 'chapter' || kind === 'section' ? ' and everything in it' : ''}`} onClick={() => erase(id)} /></footer>
  </div>;
}

export const setJob = (p: Pin, job: Job) => act(() => patch(doc, 'pins', p.id, { job }));
export const JobPick = ({ value, onChange }: { value: Job; onChange(j: Job): void }) => <Menu className="tag job" button={<>For {JOBS[value].toLowerCase()}<ChevronDown size={12} /></>} label="Who this note is for">{(Object.keys(JOBS) as Job[]).map((j) => <Item key={j} on={j === value} onClick={() => onChange(j)}>{JOBS[j]}</Item>)}</Menu>;
export function addNote(on: string, at?: { x: number; y: number }) {
  const story = rowOf(now(), on)!.story, ord = (pinsOf(now(), on).at(-1)?.ord ?? 0) + 1;
  return act(() => insert(doc, 'pins', { story, on, kind: 'note', text: '', job: 'all', ord, by: me().name, at: Date.now(), ...at }));
}
function Notes({ id }: { id: string }) {
  const d = useData(), u = useUi(), pins = pinsOf(d, id), notes = pins.filter((p) => p.kind === 'note'), pictures = pins.filter((p) => p.kind !== 'note'), whys = whysOn(d, id), [last, setLast] = useState('');
  useEffect(() => { if (whys.some((c) => c.id === u.focus)) document.getElementById(`why-${u.focus}`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, [u.focus]);
  /** An explanation, and under it those of its own words. */
  const why = (c: Comment): ReactNode => { const more = whysAt(d, `${c.id}.text`); return <Fragment key={c.id}><article id={`why-${c.id}`} className={cx('note why', u.focus === c.id && 'on')} onClick={(e) => { if (!(e.target as HTMLElement).closest('[data-remark]')) go({ focus: c.id }); }}><blockquote>{c.quote}</blockquote><Field of={`${c.id}.text`} lines value={c.text} label="The explanation" onChange={(v) => typing(() => patch(doc, 'comments', c.id, { text: v }))} /><footer><small>{c.by}</small><IconButton icon={Trash2} size={14} label="Delete the explanation" onClick={(e) => { e.stopPropagation(); removeWhy(c.id); removed('Explanation'); }} /></footer></article>{more.length > 0 && <div className="deeper">{more.map(why)}</div>}</Fragment>; };
  return <div className="notes" data-page={id}>
    {whys.length > 0 && <><h4>Explanatory side notes</h4>{whys.filter((c) => !whys.some((x) => c.field === `${x.id}.text`)).map(why)}<h4>For the team</h4></>}
    {!notes.length && <p className="empty"><StickyNote size={22} strokeWidth={1.5} />Notes are for the team, not for the story: a mood, a constraint, a question. Mark who each one is for. To explain words of the story to its readers, select them and press {prefs.value.whyKey ?? WHY_KEY}, or right-click them.</p>}
    {notes.map((p) => <article key={p.id} className="note" data-job={p.job}><Field of={`${p.id}.text`} lines autoFocus={p.id === last} value={p.text} label="Note" onChange={(v) => typing(() => patch(doc, 'pins', p.id, { text: v }))} /><footer><JobPick value={p.job} onChange={(j) => setJob(p, j)} /><small>{p.by}</small><IconButton icon={Trash2} size={14} label="Delete the note" onClick={() => { remove('pins', p.id); removed('Note'); }} /></footer></article>)}
    <button className="btn quiet" onClick={() => setLast(addNote(id))}><Plus size={16} />Note</button>
    <h4>Moodboard</h4>
    {pictures.length > 0 && <div className="thumbs">{pictures.map((p) => <button key={p.id} title={p.text || 'Open the board'} onClick={() => go({ panel: 'board', focus: p.id })}><Pic thumb file={p.file!} kind={p.kind} text={p.text} /></button>)}</div>}
    <div className="line"><button className="btn quiet" onClick={async () => void addFiles(id, await pickFiles())}><ImagePlus size={16} />Pictures or videos</button><button className="btn quiet" onClick={() => go({ panel: 'board' })}><LayoutDashboard size={16} />Open the board</button></div>
  </div>;
}

function Thread({ c, whole }: { c: Comment; whole?: boolean }) {
  const d = useData(), u = useUi(), ref = useRef<HTMLElement>(null), [text, setText] = useState(''), replies = commentsOn(d, c.on).filter((x) => x.re === c.id), on = u.focus === c.id, pin = c.pin ? d.pins.get(c.pin) : undefined;
  useEffect(() => { if (on) ref.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, [on]);
  const reply = () => { if (text.trim()) act(() => insert(doc, 'comments', { story: c.story, on: c.on, by: me().name, color: me().color, at: Date.now(), text: text.trim(), re: c.id })); setText(''); };
  return <article ref={ref} data-page={c.on} className={cx('talk', on && 'on', c.done && 'done')} onClick={(e) => { if (!(e.target as HTMLElement).closest('[data-sheet], .why-at')) go({ focus: c.id, ...(whole ? { page: c.on } : {}) }); }}>
    {whole && <h5>{titleOf(rowOf(d, c.on)!)}</h5>}{pin?.file && !pin.gone && <Pic thumb file={pin.file} kind={pin.kind} />}{c.quote && <blockquote>{c.quote}</blockquote>}
    {[c, ...replies].map((x) => <div key={x.id} className="say"><Face name={x.by} color={x.color} /><div><b>{x.by}</b><small>{ago(x.at)}</small><p><Told text={x.text} of={`${x.id}.text`} /></p></div></div>)}
    <footer onClick={(e) => e.stopPropagation()}><Field lines={false} className="draft" value={text} label="Reply" onChange={setText} onEnter={reply} /><IconButton icon={c.done ? RotateCcw : Check} size={15} label={c.done ? 'Open again' : 'Settled'} onClick={() => act(() => patch(doc, 'comments', c.id, { done: c.done ? undefined : true }))} />{c.by === me().name && <IconButton icon={Trash2} size={14} label="Delete the comment" onClick={() => { remove('comments', c.id); removed('Comment'); }} />}</footer>
  </article>;
}
export function Composer({ on, quote, pin, id, onDone, autoFocus }: { on: string; quote?: string; pin?: string; id?: string; onDone?(): void; autoFocus?: boolean }) {
  const [text, setText] = useState('');
  const send = () => { const t = text.trim(); if (!t) return; const m = me(), n = act(() => insert(doc, 'comments', { id, story: rowOf(now(), on)!.story, on, by: m.name, color: m.color, at: Date.now(), text: t, quote: quote || undefined, pin })); setText(''); go({ focus: n }); onDone?.(); };
  return <div className="composer">{quote && <blockquote>{quote}</blockquote>}<Field lines autoFocus={autoFocus} className="draft" value={text} label="Write a comment" onChange={setText} /><div className="line">{onDone && <button className="btn quiet" onClick={onDone}>Cancel</button>}<button className="btn main" disabled={!text.trim()} onClick={send}>Comment</button></div></div>;
}
function Comments({ id }: { id: string }) {
  const d = useData(), u = useUi(), w = useCell(draft), [whole, setWhole] = useState<'page' | 'all'>(id ? 'page' : 'all'), [done, setDone] = useState(false), all = whole === 'all' || !id;
  const list = (all ? [...d.comments.values()].filter((c) => c.story === u.story && !c.gone && !c.why && isLive(d, c.on)).sort((a, b) => b.at - a.at) : commentsOn(d, id)).filter((c) => !c.re), open = list.filter((c) => !c.done), old = list.filter((c) => c.done);
  return <div className="comments">
    <Segments<'page' | 'all'> label="Which comments" value={all ? 'all' : 'page'} options={[{ id: 'page', name: 'This page' }, { id: 'all', name: 'Whole story' }]} onChange={setWhole} />
    {!all && (w?.on === id ? <Composer key={w.id} autoFocus on={id} id={w.id} quote={w.quote} pin={w.pin} onDone={() => draft.set(null)} /> : <Composer on={id} />)}
    {open.map((c) => <Thread key={c.id} c={c} whole={all} />)}
    {!open.length && <p className="empty">{all ? 'No open comment in this story.' : 'Nothing said yet. Select words in the text to comment on them.'}</p>}
    {old.length > 0 && <button className="btn quiet" onClick={() => setDone(!done)}>{done ? 'Hide' : 'Show'} {old.length} settled</button>}{done && old.map((c) => <Thread key={c.id} c={c} whole={all} />)}
  </div>;
}

export function Side() {
  const d = useData(), u = useUi(), id = isLive(d, u.page) ? u.page : '';
  const all = useCell(chats).length, notes = pinsOf(d, id).filter((p) => p.kind === 'note').length + whysOn(d, id).length, talk = commentsOn(d, id).filter((c) => !c.done && !c.re).length, tab: Tab = u.tab === 'chat' && all ? 'chat' : !id ? 'comments' : u.tab === 'chat' ? 'about' : u.tab;
  return <aside className="side" aria-label="Details">
    <Segments className="tabs" label="Details" value={tab} options={[...(id ? [{ id: 'about' as const, name: 'About' }, { id: 'notes' as const, name: notes ? `Notes ${notes}` : 'Notes' }] : []), { id: 'comments' as const, name: talk ? `Comments ${talk}` : 'Comments' }, ...(all ? [{ id: 'chat' as const, name: all > 1 ? `Chats ${all}` : 'Chat' }] : [])]} onChange={(t) => go({ tab: t })} />
    <div className="side-body">{tab === 'chat' ? <Chats /> : tab === 'about' ? <About id={id} /> : tab === 'notes' ? <Notes id={id} key={id} /> : <Comments id={id} key={id} />}</div>
  </aside>;
}
