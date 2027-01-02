// Search, settings, conflicts, deleted pages, tentpoles, and the first minutes with the app.
import { COLORS } from '../core/bridge.ts';
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { BookA, BookMarked, Check, CircleQuestionMark, Copy, CornerDownRight, FileText, FolderOpen, Hourglass, Image, Layers, Lightbulb, MapPin, MessageSquare, Plus, RefreshCw, RotateCcw, Save, Search as Glass, Skull, Split, StickyNote, Trash2, User, type LucideIcon } from 'lucide-react';
import { WHY_KEY, keysOf, keysProblem } from '../core/keys.ts';
import type { Json } from '../core/merge.ts';
import { PAGES, RANKS, STRUCTURES, conflictsOf, createStory, insert, patch, polesOf, storiesOf, type Conflict, type Data } from '../core/model.ts';
import { search, type Hit, type HitKind } from '../core/search.ts';
import { AssistantSettings, HelpSettings } from './Assistant.tsx';
import { Dialog, IconButton, Item, Menu, Segments, ago, cx, useClock } from './bits.tsx';
import { Field } from './Field.tsx';
import { titleOf } from './Outline.tsx';
import { Prose, whenLabel } from './Prose.tsx';
import { about, act, bridge, decide, digest, doc, go, me, net, now, prefs, release, restore, rowOf, setPrefs, toast, typing, useCell, useData, useUi, saveNow } from './store.ts';

const close = () => go({ panel: '' });
const KIND: Record<HitKind, [string, LucideIcon]> = { story: ['Story', FileText], context: ['Before the story', Hourglass], chapter: ['Chapter', BookMarked], section: ['Section', Layers], scene: ['Scene', FileText], character: ['Character', User], location: ['Location', MapPin], monster: ['Bestiary', Skull], term: ['Glossary', BookA], side: ['Side note', Lightbulb], choice: ['Choice', Split], note: ['Note', StickyNote], picture: ['Picture', Image], comment: ['Comment', MessageSquare], why: ['Explanation', CircleQuestionMark] };
const Marked = ({ text, marks }: { text: string; marks: [number, number][] }) => { const out: ReactNode[] = []; let at = 0; for (const [a, b] of marks) { if (a < at) continue; out.push(text.slice(at, a), <mark key={a}>{text.slice(a, b)}</mark>); at = b; } return <>{out}{text.slice(at)}</>; };

export function SearchPanel() {
  const d = useData(), u = useUi(), [q, setQ] = useState(''), [kind, setKind] = useState<HitKind | ''>(''), [at, setAt] = useState(0), list = useRef<HTMLDivElement>(null);
  const all = useMemo(() => search(d, q, (id) => digest(id).text, u.story), [d, q]), kinds = [...new Set(all.map((h) => h.kind))], hits = kind ? all.filter((h) => h.kind === kind) : all, many = storiesOf(d).length > 1;
  const open = (h: Hit) => { const why = h.kind === 'why', comment = h.kind === 'comment', pin = h.kind === 'picture'; go({ panel: pin ? 'board' : '', story: h.story, page: h.page, view: 'page', focus: comment || pin || why ? h.id : '', ...(comment ? { side: true, tab: 'comments' as const } : h.kind === 'note' || why ? { side: true, tab: 'notes' as const } : {}) }); };
  useEffect(() => setAt(0), [q, kind]);
  useEffect(() => { list.current?.querySelector('.on')?.scrollIntoView({ block: 'nearest' }); }, [at]);
  return <Dialog bare title="Search" className="search" onClose={close}><label className="search-box"><Glass size={18} /><input autoFocus value={q} placeholder="Scenes, characters, locations, monsters, words, comments…" aria-label="Search" onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'ArrowDown') setAt((n) => Math.min(n + 1, hits.length - 1)); else if (e.key === 'ArrowUp') setAt((n) => Math.max(0, n - 1)); else if (e.key === 'Enter' && hits[at]) open(hits[at]); else return; e.preventDefault(); }} /></label>
    {kinds.length > 1 && <div className="kinds"><button className={cx('tag', !kind && 'on')} onClick={() => setKind('')}>All {all.length}</button>{kinds.map((k) => <button key={k} className={cx('tag', kind === k && 'on')} onClick={() => setKind(kind === k ? '' : k)}>{KIND[k][0]} {all.filter((h) => h.kind === k).length}</button>)}</div>}
    <div className="hits" ref={list}>{hits.map((h, i) => { const [name, I] = KIND[h.kind]; return <button key={`${h.kind}${h.id}`} className={cx(i === at && 'on')} onClick={() => open(h)} onMouseMove={() => setAt(i)}><I size={16} strokeWidth={1.7} /><span><b>{h.title}</b><small><Marked text={h.line} marks={h.marks} /></small></span><em>{name}{many && h.story !== u.story && `, ${d.stories.get(h.story)?.title}`}</em></button>; })}
      {q.trim() && !hits.length && <p className="empty">Nothing has all of these words. Try fewer of them.</p>}</div></Dialog>;
}

function You() {
  const p = useCell(prefs);
  return <section><h3>You</h3><div className="form"><label>Your name<input value={p.name} placeholder="Shown on your comments" onChange={(e) => setPrefs({ name: e.target.value })} /></label><div className="label">Your color<div className="swatches">{COLORS.map((c) => <button key={c} type="button" aria-label={`Color ${c}`} aria-pressed={p.color === c} style={{ background: c }} onClick={() => setPrefs({ color: c })}>{p.color === c && <Check size={14} color="#fff" />}</button>)}</div></div>
    <div className="label">Appearance<Segments label="Appearance" value={p.theme} options={[{ id: 'system', name: 'System' }, { id: 'light', name: 'Light' }, { id: 'dark', name: 'Dark' }]} onChange={(theme) => setPrefs({ theme })} /></div></div></section>;
}
const attempt = (f: () => Promise<unknown>) => f().catch((e: Error) => toast(e.message, true));
export const stateText = (n: ReturnType<typeof useCell<typeof net.value>>) => n.role === 'server' ? (n.state === 'online' ? (n.server!.people ? `Serving ${n.server!.people} ${n.server!.people === 1 ? 'teammate' : 'teammates'}` : 'Serving, nobody else is connected') : 'Not serving') : { none: 'On this computer only', connecting: 'Connecting…', online: n.files ? `Online, ${n.files} ${n.files === 1 ? 'file' : 'files'} to copy` : 'Online, everything is shared', offline: 'Offline, your work is safe here' }[n.state];

/** The connection at a glance, when everything was last saved and shared, and a button to do it now. */
export function Status() {
  const n = useCell(net), l = n.link?.joined ? n.link : undefined, when = (t: number) => (t ? ago(t) : 'not yet'); useClock();
  const word = n.role === 'server' ? (n.state === 'online' ? 'Serving' : 'Not serving') : n.state === 'none' ? 'Local' : n.state === 'online' ? (n.files ? `${n.files} to copy` : 'Online') : n.state === 'offline' ? 'Offline' : 'Connecting';
  const [did, at] = !l ? ['saved', n.savedAt] : n.state === 'online' ? ['saved', l.savedAt] : ['synced', l.syncedAt];
  return <Menu align="end" className={cx('net', n.state, n.problem && 'problem')} label={stateText(n)} title={[stateText(n), n.problem].filter(Boolean).join('. ')} button={<><i className="dot" />{word}{at > 0 && <small>{did} {ago(at)}</small>}</>}>
    <div className="status"><p className={cx('state', n.state)}><i className="dot" />{stateText(n)}{n.problem && <small>{n.problem}</small>}</p>
      <dl>{l && <><dt>Synced with the server</dt><dd>{when(l.syncedAt)}</dd><dt>Saved by the server</dt><dd>{when(l.savedAt)}</dd></>}<dt>{n.role === 'server' ? 'Database saved' : 'Saved on this computer'}</dt><dd>{when(n.savedAt)}</dd></dl>
      <div className="line"><button type="button" className="btn main" onClick={() => void saveNow()}><Save size={16} />Save now</button><button type="button" className="btn quiet" onClick={(e) => { (e.currentTarget.closest('[popover]') as HTMLElement).hidePopover(); go({ panel: 'settings' }); }}>Settings</button><kbd>Ctrl S</kbd></div></div></Menu>;
}

function ServerSettings() {
  const n = useCell(net), s = n.server!, [port, setPort] = useState(String(s.port)), [copied, setCopied] = useState(false), chosen = s.adapters.find((a) => a.name === s.adapter);
  const save = () => { if (Number(port) !== s.port) void bridge.server({ port: Number(port) }).catch((e: Error) => { toast(e.message, true); setPort(String(s.port)); }); };
  return <><section><h3>Server</h3><p className={cx('state', n.state)}><i className="dot" />{stateText(n)}{n.problem && <small>{n.problem}</small>}</p>
    <div className="form"><div className="label">Network to listen on<Menu className="pick wide" button={<>{s.adapter ? `${s.adapter} (${chosen?.addresses[0] ?? 'not connected'})` : 'Every network'}</>} label="Network to listen on"><Item on={!s.adapter} hint={s.computer} onClick={() => attempt(() => bridge.server({ adapter: '' }))}>Every network</Item>{s.adapters.map((a) => <Item key={a.name} on={a.name === s.adapter} hint={a.addresses[0]} onClick={() => attempt(() => bridge.server({ adapter: a.name }))}>{a.name}</Item>)}</Menu></div>
      <label>Port<input inputMode="numeric" value={port} onChange={(e) => setPort(e.target.value.replace(/\D/g, ''))} onBlur={save} onKeyDown={(e) => { if (e.key === 'Enter') save(); }} /></label></div>
    <p className="hint">Reachable at {[s.computer, ...(chosen ? [chosen] : s.adapters).map((a) => a.addresses[0])].map((a) => `${a}:${s.port}`).join(', ')}</p></section>
    <section><h3>Invite your team</h3><p className="hint">Each teammate pastes this line in Intrigue on their computer. It opens your stories: send it privately.</p><div className="invite"><code>{s.invite}</code><button className="btn main" onClick={() => { void navigator.clipboard.writeText(s.invite); setCopied(true); setTimeout(() => setCopied(false), 2000); }}>{copied ? <Check size={16} /> : <Copy size={16} />}{copied ? 'Copied' : 'Copy'}</button></div>
      <Menu className="btn quiet" button={<><RefreshCw size={16} />Replace the invitation</>} label="Replace the invitation"><p className="hint pad">Everybody is disconnected and needs the new line to come back.</p><Item danger onClick={() => attempt(() => bridge.newKey())}>Replace it</Item></Menu></section>
    <section><h3>Database</h3><p className="hint path">{s.folder}</p><div className="form"><label>Save every<span className="unit"><input type="number" min={1} max={120} defaultValue={s.every} onBlur={(e) => attempt(() => bridge.server({ every: Number(e.target.value) || 5 }))} />minutes</span></label></div>
      <div className="line"><button className="btn" onClick={() => void saveNow()}><Save size={16} />Save now</button><button className="btn quiet" onClick={() => void bridge.openFolder()}><FolderOpen size={16} />Open the folder</button>{n.savedAt > 0 && <small>Last save {ago(n.savedAt)}</small>}</div>
      <label className="check"><input type="checkbox" checked={s.atLogin} onChange={(e) => attempt(() => bridge.server({ atLogin: e.target.checked }))} />Start serving when Windows starts</label></section></>;
}
export function Join({ onDone }: { onDone?(): void }) {
  const [text, setText] = useState(''), [other, setOther] = useState(false), [bad, setBad] = useState('');
  const join = (fresh?: boolean) => bridge.join({ invite: text, fresh }).then((r) => { if (r.other) setOther(true); else { setText(''); setOther(false); setBad(''); onDone?.(); } }, (e: Error) => setBad(e.message));
  if (other) return <div className="ask-box"><p>This computer holds stories from another server. Share them with this team too?</p><div className="line"><button className="btn main" onClick={() => void join(true)}>No, start with an empty copy</button><button className="btn" onClick={() => void join(false)}>Yes, bring them along</button><button className="btn quiet" onClick={() => setOther(false)}>Cancel</button></div><small className="hint">The current copy stays in the data folder either way.</small></div>;
  return <form className="join" onSubmit={(e) => { e.preventDefault(); void join(); }}><input value={text} placeholder="Paste the invitation" aria-label="Invitation" spellCheck={false} onChange={(e) => { setText(e.target.value); setBad(''); }} /><button className="btn main" disabled={!text.trim()}>Join</button>{bad && <p className="bad">{bad}</p>}</form>;
}
function ClientSettings() {
  const n = useCell(net), l = n.link!, [host, setHost] = useState(l.host), [port, setPort] = useState(String(l.port));
  useEffect(() => { setHost(l.host); setPort(String(l.port)); }, [l.host, l.port]);
  const save = () => { if (l.joined && (host.trim() !== l.host || Number(port) !== l.port)) attempt(() => bridge.join({ host, port: Number(port) })); };
  return <section><h3>Your team’s server</h3><p className={cx('state', n.state)}><i className="dot" />{stateText(n)}{n.problem && <small>{n.problem}</small>}</p>
    {l.joined && <><div className="form"><label>Address of the server<input value={host} spellCheck={false} onChange={(e) => setHost(e.target.value)} onBlur={save} onKeyDown={(e) => { if (e.key === 'Enter') save(); }} /></label><label>Port<input inputMode="numeric" value={port} onChange={(e) => setPort(e.target.value.replace(/\D/g, ''))} onBlur={save} onKeyDown={(e) => { if (e.key === 'Enter') save(); }} /></label></div></>}
    <p className="hint">{l.joined ? 'Another invitation replaces this server.' : 'Paste the line that the owner of the server sent you. Until then, everything stays on this computer.'}</p><Join />
    <div className="line"><button className="btn quiet" onClick={() => void bridge.openFolder()}><FolderOpen size={16} />Open the local copy</button>{l.joined && <button className="btn quiet" onClick={() => attempt(() => bridge.leave())}>Disconnect</button>}</div></section>;
}
function SecondWindow() {
  const p = useCell(prefs);
  return <section><h3>Second window</h3><label className="check"><input type="checkbox" checked={!!p.second} onChange={(e) => setPrefs({ second: e.target.checked })} />Show characters, locations, monsters, words and side notes in a second window</label><p className="hint">Good with two screens. A click on a name in the side list shows it there, to read, and your scene stays where it is. Double-click to open its page here.</p></section>;
}
function Keys() {
  const p = useCell(prefs), keys = p.whyKey ?? WHY_KEY, [on, setOn] = useState(false), [bad, setBad] = useState('');
  const press = (e: KeyboardEvent) => {
    if (!on || e.key === 'Tab') return; e.preventDefault(); e.stopPropagation(); if (e.repeat) return;
    if (e.key === 'Escape') { setOn(false); setBad(''); return; }
    const k = keysOf(e.nativeEvent), no = k && keysProblem(k); if (!k) return; setBad(no); if (!no) { setPrefs({ whyKey: k === WHY_KEY ? undefined : k }); setOn(false); }
  };
  return <section><h3>Keyboard</h3><div className="line-item"><span>Add an explanatory side note</span><div className="line">{p.whyKey && <button type="button" className="btn quiet" onClick={() => { setPrefs({ whyKey: undefined }); setBad(''); }}>Back to {WHY_KEY}</button>}<button type="button" className="btn" aria-label={on ? 'Press the new keys' : `Add an explanatory side note: ${keys}. Change these keys`} onClick={() => { setOn(true); setBad(''); }} onBlur={() => { setOn(false); setBad(''); }} onKeyDown={press}>{on ? 'Press the new keys…' : keys}</button></div></div>
    {bad && <p className="bad" role="alert">{bad}</p>}<p className="hint">Select words in any text of the story, then press these keys. With nothing selected, they take the word at the cursor. Click the keys to change them.</p></section>;
}
function Updates() {
  const p = useCell(prefs), n = useCell(net), own = useCell(release), [s, setS] = useState<{ busy?: string; found?: { version: string; notes: string } | null; bad?: string }>({}), found = s.found ?? own, alone = !!own && found?.version === own.version && !p.byHand, server = n.role === 'server', when = server ? 'when you close this window' : 'when you close Intrigue';
  const check = () => { setS({ busy: 'Checking…' }); bridge.checkUpdate().then((found) => setS({ found }), (e: Error) => setS({ bad: e.message })); };
  const install = () => { setS({ ...s, busy: 'Downloading…' }); bridge.installUpdate((n) => setS((x) => ({ ...x, busy: n < 1 ? `Downloading, ${Math.round(n * 100)}%` : 'Installing. Intrigue comes back by itself.' }))).catch((e: Error) => setS({ bad: e.message })); };
  return <section><h3>Updates</h3><p className="hint">You have Intrigue {about.version}.{s.found === null && ' It is the latest version.'}</p>{s.bad && <p className="bad">{s.bad}</p>}
    {found && !s.busy && <div className="ask-box"><p><b>Intrigue {found.version} is ready.</b> {alone ? `It installs ${when}. Or update now and come back here.` : 'It installs by itself and brings you back here.'}</p>{found.notes && <pre>{found.notes.slice(0, 1200)}</pre>}<button className="btn main" onClick={install}>Update now</button></div>}
    {s.busy ? <p className="state connecting"><i className="dot" />{s.busy}</p> : !found && <button className="btn" onClick={check}><RefreshCw size={16} />Check for updates</button>}
    <label className="check"><input type="checkbox" checked={!p.byHand} onChange={(e) => setPrefs({ byHand: !e.target.checked })} />Install updates {when}</label><p className="hint">Intrigue looks for a new version on GitHub when it starts and every few hours. Nothing of your stories is sent. If it was installed for everyone, Windows asks for permission each time.{server && ' Afterwards it goes on serving, and your team reconnects by itself.'}</p></section>;
}
export function Settings() { const n = useCell(net); return <Dialog title="Settings" className="settings" onClose={close}><You /><SecondWindow /><Keys /><HelpSettings />{n.role === 'server' ? <><AssistantSettings /><ServerSettings /></> : <ClientSettings />}<Updates /></Dialog>; }

const FIELDS: Record<string, string> = { title: 'Title', hook: 'One line', body: 'Text', gone: 'Deleted or not', kind: 'Kind', need: 'For the player', cut: 'If time runs out', pole: 'Tentpole', heat: 'Tension', tags: 'Tags', aka: 'Also called', rank: 'Rank', titles: 'Titles', quote: 'Quote', why: 'Why', detail: 'Detail', tutorial: 'Tutorial', ask: 'Question', onlyIf: 'Plays', cover: 'Cover', tint: 'Paper', label: 'Name', effect: 'What it changes', text: 'Text', name: 'Name', job: 'For', at: 'Place', url: 'Link', from: 'Start', to: 'End', loop: 'Again and again', plain: 'Only the link', file: 'Picture' };
const WORDS: Record<string, string> = { must: 'Mandatory', optional: 'Optional', keep: 'Keep', maybe: 'Can be cut', cut: 'Cut', scene: 'Scene', gap: 'Gap', ending: 'Ending', all: 'Everyone', art: 'Art', level: 'Level design', sound: 'Sound', in: 'Here', last: 'Here, then leaves', out: 'Not here', ...RANKS };
const say = (d: Data, field: string, v: unknown): string => field[0] === '@' ? WORDS[String(v)] ?? 'Nothing changes here' : v === null || v === undefined || v === '' ? 'Empty' : field === 'tutorial' ? (v ? 'With a tutorial' : 'Without a tutorial') : field === 'gone' ? 'Delete it' : field === 'pole' ? d.poles.get(String(v))?.name ?? 'None' : field === 'onlyIf' ? whenLabel(d, v as string[]) : Array.isArray(v) ? v.join(', ') || 'None' : (['need', 'cut', 'kind', 'job', 'rank'].includes(field) && WORDS[String(v)]) || String(v);
/** Only the blocks that differ, so that the eye finds the clash at once. */
function differing(mine: Json, theirs: Json): [Json[], Json[]] { const a = mine.content ?? [], b = theirs.content ?? [], ka = new Set(a.map((x) => JSON.stringify(x))), kb = new Set(b.map((x) => JSON.stringify(x))); return [a.filter((x) => !kb.has(JSON.stringify(x))), b.filter((x) => !ka.has(JSON.stringify(x)))]; }
function Clash({ c }: { c: Conflict }) {
  const d = useData(), row = d[c.table].get(c.row) as { on?: string; scene?: string; title?: string; kind?: string; name?: string; label?: string } | undefined, page = rowOf(d, row?.on ?? row?.scene ?? c.row), body = c.field === 'body', [mine, theirs] = body ? differing(c.mine as Json, c.theirs as Json) : [[], []];
  const side = (which: 'mine' | 'theirs', blocks: Json[]) => <div className="version"><h4>{which === 'mine' ? `${c.by}, while offline` : 'The team'}{which === 'theirs' && c.field !== 'gone' && <small>shown now</small>}</h4>{body ? (blocks.length ? <Prose blocks={blocks} data={d} /> : <p className="hint">Removed this part</p>) : <p>{c.field === 'gone' && !c[which] ? 'Keep it, there is new work in it' : say(d, c.field, c[which])}</p>}<button className="btn" onClick={() => decide(c, which)}>Use this one</button></div>;
  return <article className="clash"><header><b>{page ? titleOf(page) : row?.name ?? row?.label ?? 'Untitled'}</b><span>{c.field[0] === '@' ? d.sheets.get(c.field.slice(1))?.title || 'Unnamed' : c.table === 'parts' && body ? row?.title || 'Text' : FIELDS[c.field] ?? c.field}</span><small>{ago(c.at)}</small></header><div>{side('mine', mine)}{side('theirs', theirs)}</div></article>;
}
export function Conflicts() {
  const d = useData(), u = useUi(), list = conflictsOf(d, u.story);
  return <Dialog wide title="Changed on both sides" onClose={close}><p className="hint">Everything else was merged. For these, two people changed the same thing while apart: pick what stays. You can undo a choice with Ctrl+Z.</p>{list.map((c) => <Clash key={c.id} c={c} />)}{!list.length && <p className="empty"><Check size={24} />All settled.</p>}</Dialog>;
}

export function Trash() {
  const d = useData(), u = useUi(), gone = PAGES.flatMap((t) => [...d[t].values()].filter((x) => x.gone && (t === 'stories' || x.story === u.story)).map((x) => ({ t, x }))).sort((a, b) => b.x.gone! - a.x.gone!);
  return <Dialog title="Deleted pages" onClose={close}>{gone.map(({ t, x }) => <div className="line-item" key={x.id}><span><b>{titleOf(x)}</b><small>{{ stories: 'Story', chapters: d.chapters.get(x.id)?.before ? 'Before the story' : 'Chapter with everything in it', sections: 'Section with its scenes', scenes: 'Scene', sheets: { character: 'Character', location: 'Location', monster: 'Monster', term: 'Word of the glossary', note: 'Side note' }[d.sheets.get(x.id)?.kind ?? 'note'] }[t]}, deleted {ago(x.gone!)}</small></span><button className="btn" onClick={() => { restore(x.id); go({ story: x.story, page: x.id }); }}><RotateCcw size={16} />Restore</button></div>)}{!gone.length && <p className="empty">Nothing was deleted.</p>}</Dialog>;
}

export function Poles() {
  const d = useData(), u = useUi(), poles = polesOf(d, u.story), usual = (name: string) => STRUCTURES.flatMap((s) => s.poles).find((p) => p[0] === name)?.[2];
  const use = (s: (typeof STRUCTURES)[number]) => act(() => {
    // Tentpoles with the same name keep their scene; the others go.
    for (const p of poles) if (!s.poles.some(([n]) => n === p.name)) { patch(doc, 'poles', p.id, { gone: Date.now() }); for (const x of now().scenes.values()) if (x.pole === p.id) patch(doc, 'scenes', x.id, { pole: undefined }); }
    for (const [name, at, help] of s.poles) { const had = poles.find((p) => p.name === name); if (had) patch(doc, 'poles', had.id, { at, help }); else insert(doc, 'poles', { story: u.story, name, at, help }); }
  });
  return <Dialog title="Tentpoles" onClose={close}><p className="hint">The big moments that hold the story up. Pick a structure, then rename, add or remove what you like.</p>
    <div className="structures">{STRUCTURES.map((s) => { const on = s.poles.length === poles.length && s.poles.every(([n]) => poles.some((p) => p.name === n)); return <button key={s.name} className={cx(on && 'on')} onClick={() => use(s)}><b>{s.name}</b><small>{s.about}</small></button>; })}</div>
    {poles.map((p) => <div className="pole-row" key={p.id}><input className="percent" type="number" min={0} max={100} aria-label={`Usual place of ${p.name}, in percent`} value={Math.round(p.at * 100)} onChange={(e) => typing(() => patch(doc, 'poles', p.id, { at: Math.max(0, Math.min(100, Number(e.target.value))) / 100 }))} /><span>%</span><div><Field value={p.name} label="Name" onChange={(v) => typing(() => patch(doc, 'poles', p.id, { name: v }))} /><Field className="effect" value={p.help} label={usual(p.name) ?? 'What it is for'} onChange={(v) => typing(() => patch(doc, 'poles', p.id, { help: v }))} /></div><IconButton icon={Trash2} size={15} label={`Remove ${p.name}`} onClick={() => act(() => patch(doc, 'poles', p.id, { gone: Date.now() }))} /></div>)}
    <button className="btn quiet" onClick={() => act(() => insert(doc, 'poles', { story: u.story, name: 'New tentpole', at: 0.5, help: '' }))}><Plus size={16} />Tentpole</button></Dialog>;
}

export function newStory(title = '') { const ids = act(() => createStory(doc, title, (storiesOf(now()).at(-1)?.ord ?? 0) + 1, me())); go({ story: ids.story, page: ids.story, view: 'page', panel: '' }); }
export async function example() { const { makeExample } = await import('./example.ts'); const id = await makeExample(); go({ story: id, page: '', view: 'map', panel: '' }); }

/** Before the first story: who you are, and where the stories are. */
export function Welcome() {
  const n = useCell(net), p = useCell(prefs), [busy, setBusy] = useState(false), named = !!p.name.trim(), waiting = n.role === 'client' && n.link?.joined;
  return <div className="welcome"><div><h1>Intrigue</h1><p>The story of your game as a map, a page, and something your team wants to read.</p>
    <You />
    {n.role === 'client' && <section><h3>Join your team</h3>{waiting ? <p className={cx('state', n.state)}><i className="dot" />{n.state === 'online' ? 'Connected. No story there yet.' : stateText(n)}{n.problem && <small>{n.problem}</small>}</p> : <Join />}</section>}
    <section><h3>{n.role === 'client' ? 'Or start here' : 'Start'}</h3><div className="line"><button className="btn main" disabled={!named} onClick={() => newStory()}><Plus size={16} />New story</button><button className="btn" disabled={!named || busy} onClick={() => { setBusy(true); void example().catch((e: Error) => toast(e.message, true)).finally(() => setBusy(false)); }}><CornerDownRight size={16} />{busy ? 'Painting the pictures…' : 'Open an example'}</button></div>{!named && <p className="hint">Type your name first, so that your team knows who wrote what.</p>}</section></div></div>;
}
