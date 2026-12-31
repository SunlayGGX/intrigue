// The reader: the story full screen, a breath at a time, with its pictures, and the choices to make as the player.
import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, MessageSquarePlus, RotateCcw, Split, StickyNote, X } from 'lucide-react';
import { pathFor, plays } from '../core/flow.ts';
import type { Json } from '../core/merge.ts';
import { JOBS, chapterNumber, chapterOf, coverOf, optionsOf, pinsOf, scenesOf, type Chapter, type Data, type Job, type Option, type Scene, type Section } from '../core/model.ts';
import { minutes, minutesLabel, plainText, countWords, screens } from '../core/text.ts';
import { IconButton, Pic, Segments, cx } from './bits.tsx';
import { chapterName, titleOf } from './Outline.tsx';
import { Prose, whenLabel } from './Prose.tsx';
import { Composer } from './Side.tsx';
import { bridge, digest, go, markSeen, newsOf, prefs, setPrefs, useCell, useData, useNight, useTexts, useUi } from './store.ts';

type Mode = 'short' | 'full' | 'news';
type Shot = { file: string; kind: string };
type Step = { key: string; scene?: Scene; section?: Section; chapter?: Chapter; tint: number; shot?: Shot } & ({ kind: 'chapter' | 'section' | 'title' | 'ask' | 'end' } | { kind: 'text'; blocks: Json[]; /** Why this passage is here. */ why?: string });

/** The passages of a scene that play for these picks, each with the answer it comes from. */
function passages(d: Data, json: Json, picks: ReadonlySet<string>, all: boolean): { blocks: Json[]; why?: string }[] {
  const out: { blocks: Json[]; why?: string }[] = [{ blocks: [] }];
  for (const b of json.content ?? []) {
    if (b.type !== 'variant') { out.at(-1)!.blocks.push(b); continue; }
    const when = (b.attrs?.when as string[]) ?? [];
    if (all || plays(d, when, picks)) out.push({ blocks: b.content ?? [], why: when.length ? whenLabel(d, when).replace('If: ', all ? 'If: ' : 'Because you chose: ') : undefined }, { blocks: [] });
  }
  return out.filter((p) => p.blocks.length);
}

function stepsFor(d: Data, scenes: Scene[], mode: Mode, picks: ReadonlySet<string>): Step[] {
  const out: Step[] = [], shotOf = (p: Chapter): Shot | undefined => { const c = coverOf(d, p); return c?.file ? { file: c.file, kind: c.kind } : undefined; }; let section = '', part: Chapter | undefined;
  for (const s of scenes) {
    const sec = d.sections.get(s.section)!, chapter = chapterOf(d, sec.id), base = { scene: s, section: sec, tint: sec.tint };
    if (chapter && chapter !== part && mode !== 'news') out.push({ key: chapter.id, kind: 'chapter', chapter, tint: sec.tint, shot: shotOf(chapter) });
    part = chapter;
    if (sec.id !== section && mode !== 'news') { section = sec.id; out.push({ ...base, scene: undefined, key: sec.id, kind: 'section', shot: shotOf(sec) }); }
    const own = pinsOf(d, s.id).filter((p) => p.file).map((p): Shot => ({ file: p.file!, kind: p.kind })), cover = coverOf(d, s), shots = cover?.file ? [{ file: cover.file, kind: cover.kind }, ...own.filter((x) => x.file !== cover.file)] : own;
    out.push({ ...base, key: s.id, kind: 'title', shot: shots[0] ?? digest(s.id).pictures[0] });
    if (mode !== 'short') { let n = 0; for (const p of passages(d, digest(s.id).json, picks, mode === 'news')) for (const blocks of screens({ type: 'doc', content: p.blocks })) { const alone = blocks.length === 1 && blocks[0].type === 'picture'; if (!alone) n++; out.push({ ...base, key: `${s.id} ${out.length}`, kind: 'text', blocks, why: p.why, shot: alone || !shots.length ? undefined : shots[n % shots.length] }); } }
    const options = optionsOf(d, s.id);
    if (options.length) { out.push({ ...base, key: `${s.id} ask`, kind: 'ask', shot: shots.at(-1) }); if (mode !== 'news' && !options.some((o) => picks.has(o.id))) return out; }
  }
  out.push({ key: 'end', kind: 'end', tint: 0, scene: mode === 'news' ? undefined : scenes.at(-1) });
  return out;
}
const timeOf = (s: Step) => (s.kind === 'text' ? minutes(countWords(s.blocks.map(plainText).join(' ')), s.shot ? 0.3 : 0) : s.kind === 'end' ? 0 : minutes(countWords((s.scene ?? s.section ?? s.chapter)?.hook ?? '') + 6, 0.5));

export function Read() {
  const d = useData(), u = useUi(), p = useCell(prefs), words = useTexts(), story = d.stories.get(u.story)!, [mode, setMode] = useState<Mode | ''>(''), [picks, setPicks] = useState<ReadonlySet<string>>(new Set()), [at, setAt] = useState(0), [say, setSay] = useState(false), [quote, setQuote] = useState(''), [found, setFound] = useState<ReadonlySet<string>>(new Set()), [notes, setNotes] = useState(true);
  const news = useRef<string[]>([]); if (!mode) news.current = scenesOf(d, u.story).filter((s) => s.cut !== 'cut' && s.kind !== 'gap' && newsOf(p, s)).map((s) => s.id);
  const scenesFor = (m: Mode) => (m === 'news' ? news.current.map((id) => d.scenes.get(id)!).filter((s) => s && !s.gone) : pathFor(d, u.story, picks, m === 'full'));
  const steps = useMemo(() => (mode ? stepsFor(d, scenesFor(mode), mode, picks) : []), [d, words, mode, picks]), step = steps[Math.min(at, steps.length - 1)], job = p.job ?? 'all';
  useNight(!mode || !step || (!!step.shot && ['title', 'section', 'chapter'].includes(step.kind)));
  const close = () => { bridge.fullscreen(false); go({ panel: '', ...(step?.scene ? { page: step.scene.id } : {}) }); };
  const next = () => setAt((n) => Math.min(n + 1, steps.length - 1)), back = () => setAt((n) => Math.max(0, n - 1));
  const begin = (m: Mode, from?: string) => { setMode(m); setPicks(new Set()); const s = from ? stepsFor(d, pathFor(d, u.story, new Set(), m === 'full'), m, new Set()).findIndex((x) => x.key === from) : 0; setAt(Math.max(0, s)); bridge.fullscreen(true); };
  const pick = (o: Option) => { const others = new Set(optionsOf(d, o.scene).map((x) => x.id)); setPicks(new Set([...[...picks].filter((x) => !others.has(x)), o.id])); setAt((n) => n + 1); };
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('textarea, input')) return;
      if (e.key === 'Escape') { if (say) setSay(false); else close(); } else if (!mode) return;
      else if (['ArrowRight', 'PageDown', ' ', 'Enter'].includes(e.key)) { if ((e.key === ' ' || e.key === 'Enter') && (e.target as HTMLElement).closest('button')) return; next(); } else if (['ArrowLeft', 'PageUp', 'Backspace'].includes(e.key)) back();
      else if (step?.kind === 'ask' && /^[1-9a-i]$/.test(e.key)) { const o = optionsOf(d, step.scene!.id)[e.key < 'a' ? Number(e.key) - 1 : e.key.charCodeAt(0) - 97]; if (o && mode !== 'news') pick(o); }
      else if (e.key === 'n') setNotes((v) => !v); else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f);
  });
  // A scene is read once its last screen has been shown.
  useEffect(() => {
    if (!step) return; const s = step.scene, after = steps[steps.indexOf(step) + 1];
    if (step.kind === 'section' || step.kind === 'chapter') markSeen(step.key);
    if (s && mode !== 'short' && after?.scene?.id !== s.id) markSeen(s.id);
    if (step.kind === 'end' && s?.kind === 'ending') setFound((f) => new Set([...f, s.id]));
  }, [step?.key]);
  if (!story) return null;
  const cover = coverOf(d, story) ?? scenesOf(d, story.id).map((s) => coverOf(d, s)).find((c) => c?.kind === 'image'), total = (m: Mode) => { const l = m === 'news' ? scenesFor(m) : scenesOf(d, story.id).filter((s) => s.cut !== 'cut' && s.kind !== 'gap'); return minutesLabel(l.reduce((n, s) => n + minutes((m === 'short' ? 0 : digest(s.id).words) + countWords(s.hook) + 6, 0.5), 0)); };

  if (!mode || !step) return <div className="read start" role="dialog" aria-label="Read the story">{cover?.file && <Pic className="back" file={cover.file} kind={cover.kind} play />}<div className="veil" /><IconButton className="leave" icon={X} label="Close (Esc)" onClick={close} />
    <div className="lobby"><h1>{story.title || 'Untitled story'}</h1>{story.hook && <p>{story.hook}</p>}
      <div className="modes"><button autoFocus onClick={() => begin('short')}><b>The short version</b><span>One line and one picture per scene</span><small>{total('short')}</small></button><button onClick={() => begin('full')}><b>The whole story</b><span>Screen by screen, and you make the choices</span><small>{total('full')}</small></button><button disabled={!news.current.length} onClick={() => begin('news')}><b>What is new to you</b><span>{news.current.length ? `${news.current.length} ${news.current.length === 1 ? 'scene' : 'scenes'} added or changed` : 'You have read everything'}</span><small>{news.current.length ? total('news') : ''}</small></button></div>
      <div className="for"><span>Show the notes for</span><Segments<Job> label="Notes to show" value={job} options={(Object.keys(JOBS) as Job[]).map((id) => ({ id, name: JOBS[id] }))} onChange={(j) => setPrefs({ job: j })} /></div></div></div>;

  const s = step.scene, i = steps.indexOf(step), left = steps.slice(i).reduce((n, x) => n + timeOf(x), 0), runs = steps.reduce<{ id: string; tint: number; from: number; n: number }[]>((l, x, k) => { const id = x.scene?.id ?? x.section?.id ?? x.chapter?.id ?? 'end'; if (l.at(-1)?.id === id) l.at(-1)!.n++; else l.push({ id, tint: x.tint, from: k, n: 1 }); return l; }, []);
  const mine = s && notes && step.kind !== 'end' ? pinsOf(d, s.id).filter((x) => x.kind === 'note' && x.text && (job === 'all' || x.job === job || x.job === 'all')) : [], endings = scenesOf(d, story.id).filter((x) => x.kind === 'ending' && x.cut !== 'cut');
  const nameOf = (x: Step) => (x.chapter ? chapterName(d, x.chapter) : titleOf(x.scene ?? x.section ?? { title: 'The end' }));
  const made = steps.filter((x) => x.kind === 'ask');
  return <div className={cx('read', step.kind, step.shot && 'has-shot')} data-tint={step.tint} role="dialog" aria-label="Read the story">
    <header><div className="progress" role="group" aria-label="Where you are">{runs.map((r) => <button key={r.from} data-tint={r.tint} className={steps[r.from].kind} aria-label={nameOf(steps[r.from])} title={nameOf(steps[r.from])} style={{ flexGrow: r.n }} onClick={() => setAt(r.from)}><i style={{ width: `${Math.max(0, Math.min(1, (i - r.from + 1) / r.n)) * 100}%` }} /></button>)}</div>
      <span>{mode === 'news' || steps.at(-1)!.kind === 'end' ? (left > 0.2 ? `${minutesLabel(left)} left` : '') : `${minutesLabel(left)} to the next choice`}</span><IconButton icon={StickyNote} on={notes} label="Show the notes (N)" onClick={() => setNotes(!notes)} /><IconButton icon={MessageSquarePlus} label="Comment" disabled={!s} onClick={() => { setQuote(String(getSelection() ?? '').trim().slice(0, 200)); setSay(true); }} onMouseDown={(e) => e.preventDefault()} /><IconButton icon={X} label="Close (Esc)" onClick={close} /></header>
    <main key={step.key} onClick={(e) => { if ((e.target as HTMLElement).closest('button, a, video, textarea, input') || String(getSelection() ?? '')) return; if (step.kind !== 'ask' || mode === 'news') (e.clientX < innerWidth * 0.25 ? back : next)(); }}>
      {step.shot && <div className="shot"><Pic file={step.shot.file} kind={step.shot.kind} play /></div>}
      <div className="say-it">
        {step.kind === 'chapter' && <>{step.chapter!.title && <small>{chapterNumber(d, step.chapter!)}</small>}<h1>{step.chapter!.title || chapterNumber(d, step.chapter!)}</h1><p>{step.chapter!.hook}</p></>}
        {step.kind === 'section' && <><h1>{step.section!.title || 'Untitled section'}</h1><p>{step.section!.hook}</p></>}
        {step.kind === 'title' && <>{s!.need === 'optional' && <small>Optional</small>}{s!.kind === 'ending' && <small>Ending</small>}{mode === 'news' && <small>{step.section!.title}</small>}<h1>{titleOf(s!)}</h1><p>{s!.hook}</p></>}
        {step.kind === 'text' && <>{step.why && <small className="why"><Split size={15} />{step.why}</small>}<Prose blocks={step.blocks} data={d} /></>}
        {step.kind === 'ask' && <><h1>{s!.ask || 'What do you do?'}</h1><div className="answers">{optionsOf(d, s!.id).map((o, k) => <button key={o.id} className={cx(picks.has(o.id) && 'on')} disabled={mode === 'news'} onClick={() => pick(o)}><kbd>{k + 1}</kbd><span><b>{o.label || 'Unnamed answer'}</b>{(mode === 'news' || picks.has(o.id)) && o.effect && <small>{o.effect}</small>}</span></button>)}</div></>}
        {step.kind === 'end' && <>{mode === 'news' ? <><h1>You are up to date</h1><p>That was everything new since your last visit.</p></> : s?.kind === 'ending' ? <><h1>{titleOf(s)}</h1><p>{endings.length > 1 ? `You found ${found.size || 1} of ${endings.length} endings.` : 'You reached the end.'}</p></> : <><h1>This is as far as it goes</h1><p>No ending is written for this path yet.</p></>}
          {made.length > 0 && mode !== 'news' && <div className="made"><h2>What if you had chosen differently?</h2>{made.map((x) => { const o = optionsOf(d, x.scene!.id), had = o.find((y) => picks.has(y.id)); return <button key={x.key} onClick={() => setAt(steps.indexOf(x))}><Split size={15} /><span><b>{x.scene!.ask || titleOf(x.scene!)}</b><small>You chose: {had?.label}</small></span></button>; })}</div>}
          <div className="line"><button className="btn" onClick={() => { setMode(''); setAt(0); }}><RotateCcw size={16} />Start again</button><button className="btn main" onClick={close}>Back to the story</button></div></>}
      </div>
      {mine.length > 0 && (step.kind === 'title' || step.kind === 'text') && <div className="papers">{mine.slice(0, 3).map((x) => <p key={x.id} data-job={x.job}><b>For {JOBS[x.job].toLowerCase()}</b>{x.text}</p>)}</div>}
    </main>
    <IconButton className="prev" icon={ArrowLeft} label="Back" disabled={!i} onClick={back} />{step.kind !== 'end' && (step.kind !== 'ask' || mode === 'news' || optionsOf(d, s!.id).some((o) => picks.has(o.id))) && <IconButton className="next" icon={ArrowRight} label="Next" onClick={next} />}
    {say && s && <div className="say-box"><Composer autoFocus on={s.id} quote={quote} onDone={() => setSay(false)} /></div>}
  </div>;
}
