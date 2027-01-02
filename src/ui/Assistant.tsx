// Settings of the model that helps with the writing. Only the server has one; its team uses it from there.
import { useState } from 'react';
import { ChevronDown, Download, Square, Trash2 } from 'lucide-react';
import { MODELS, type Duty } from '../core/assistant.ts';
import { IconButton, Item, Menu } from './bits.tsx';
import { bridge, net, prefs, setPrefs, toast, useCell } from './store.ts';

const ask = (p: Parameters<typeof bridge.assistant>[0]) => void bridge.assistant(p).catch((e: Error) => toast(e.message, true));
const DUTIES: [Duty, string][] = [['check', 'Checks the writing'], ['explain', 'Explains passages']];
const gb = (n: number) => `${(n / 1e9).toFixed(1)} GB`;

/** On the server: which model does what. */
export function AssistantSettings() {
  const a = useCell(net).server!.assistant, here = MODELS.filter((m) => a.here.includes(m.id)), best = a.memory >= 12 ? MODELS.find((m) => m.best) : MODELS.at(-1), [sure, setSure] = useState('');
  return <section className="assistant"><h3>Writing assistant</h3><p className="hint">A free model on this computer checks spelling, grammar and vocabulary in English and French, and explains passages to your team. It works without internet: your stories never leave your network. The computers of your teammates have nothing to install.</p>
    {MODELS.map((m) => { const on = a.coming?.id === m.id, has = a.here.includes(m.id); return <div className="line-item" key={m.id}><span><b>{m.name}{m === best && <em className="tag">Recommended</em>}</b><small>{m.about}</small><small>{gb(m.size)} to download. Quick with a graphics card of {m.memory} GB, slower without.</small>{on && <progress value={a.coming!.share} aria-label={`Download of ${m.name}`} />}</span>
      {on ? <button className="btn" onClick={() => ask({ cancel: true })}><Square size={14} />{Math.round(a.coming!.share * 100)}%, stop</button> : has ? (sure === m.id ? <button className="btn warn" onBlur={() => setSure('')} onClick={() => { setSure(''); ask({ remove: m.id }); }}>Delete {gb(m.size)}?</button> : <IconButton icon={Trash2} size={16} label={`Delete ${m.name} from this computer`} onClick={() => setSure(m.id)} />) : <button className={m === best && !here.length ? 'btn main' : 'btn'} disabled={!!a.coming} onClick={() => ask({ get: m.id })}><Download size={16} />Download</button>}</div>; })}
    {a.problem && <p className="bad">{a.problem}</p>}
    {here.length > 0 && <div className="form">{DUTIES.map(([duty, name]) => <div className="label" key={duty}>{name}<Menu className="pick wide" label={name} button={<>{here.find((m) => m.id === a.use[duty])?.name ?? 'Nobody'}<ChevronDown size={14} /></>}>{here.map((m) => <Item key={m.id} on={m.id === a.use[duty]} onClick={() => ask({ use: { [duty]: m.id } })}>{m.name}</Item>)}<hr /><Item on={!here.some((m) => m.id === a.use[duty])} onClick={() => ask({ use: { [duty]: 'off' } })}>Nobody</Item></Menu></div>)}</div>}</section>;
}
/** On every computer: what this person wants of it. */
export function HelpSettings() {
  const n = useCell(net), p = useCell(prefs), lost = p.ignored?.length ?? 0;
  return <section><h3>Help with words</h3>
    <label className="check"><input type="checkbox" checked={!p.unchecked} onChange={(e) => setPrefs({ unchecked: !e.target.checked })} />Mark mistakes in the texts</label>
    <p className="hint">{n.ai.check ? `Read by ${n.ai.check}, ${n.role === 'server' ? 'on this computer' : 'on your server'}.` : n.role === 'server' ? 'Needs a model: pick one below.' : n.state === 'online' ? 'Your server has no model for it yet.' : 'Works while you are connected to your server.'} Only you see the marks.{lost > 0 && <> <button type="button" className="inline" onClick={() => setPrefs({ ignored: [] })}>Show again the {lost === 1 ? 'one' : lost} you left as it is</button></>}</p>
    <label className="check"><input type="checkbox" checked={!p.noLookup} onChange={(e) => setPrefs({ noLookup: !e.target.checked })} />Look words up in Wiktionary</label>
    <p className="hint">Asks the internet for the one word you picked, never for the passage, or for the name of a character, a location or a monster.</p></section>;
}
