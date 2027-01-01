// “What does it mean?”: a small conversation with the model of the server about some words. Only in this window: a closed one is gone for good.
import { useEffect, useRef, useState } from 'react';
import { ArrowUp, RotateCcw, Square, X } from 'lucide-react';
import { contextFor, type Turn } from '../core/assistant.ts';
import { newId } from '../core/model.ts';
import { IconButton, cx } from './bits.tsx';
import { Field } from './Field.tsx';
import { Told } from './Prose.tsx';
import { Cell, about, bridge, digest, go, net, now, toast, ui, useCell } from './store.ts';
import type { Spot } from './Words.tsx';

interface Chat { id: string; quote: string; line: string; page: string; turns: Turn[]; busy: boolean; bad: string }
const MOST = 5;
export const chats = new Cell<Chat[]>([]);
const shown = new Cell('');
const change = (id: string, f: (c: Chat) => Partial<Chat>) => chats.set(chats.value.map((c) => (c.id === id ? { ...c, ...f(c) } : c)));

/** Asks for the next answer. The story is read again each time: it may have changed. */
async function answer(id: string) {
  const c = chats.value.find((x) => x.id === id); if (!c) return;
  change(id, () => ({ busy: true, bad: '', turns: [...c.turns, { me: false, text: '' }] }));
  const say = (text: string) => change(id, (x) => ({ turns: [...x.turns.slice(0, -1), { me: false, text: x.turns.at(-1)!.text + text }] }));
  try { await bridge.ask(id, 'explain', { context: contextFor(now(), c.page, (p) => digest(p).text), quote: c.quote, line: c.line, turns: c.turns }, say); change(id, () => ({ busy: false })); }
  catch (e) { change(id, (x) => ({ busy: false, bad: x.turns.at(-1)!.text ? '' : (e as Error).message, turns: x.turns.at(-1)!.text ? x.turns : x.turns.slice(0, -1) })); }
}
const show = () => go(ui.value.panel === 'read' ? { beside: true, tab: 'chat' } : { side: true, tab: 'chat', panel: '' });
export function explain(s: Pick<Spot, 'text' | 'line' | 'page'>) {
  if (about.second) return bridge.other({ explain: { text: s.text, line: s.line, page: s.page } }); // all chats are in one window, so that there are five at most
  if (!net.value.ai.explain) { toast(net.value.role === 'server' ? 'No model to ask yet. Download one in Settings, under “Writing assistant”.' : net.value.state === 'online' ? 'The server has no model to ask yet. Its owner can download one in its settings.' : 'The model is on the server, and the server is not connected.', true); return; }
  if (chats.value.length >= MOST) { show(); toast(`${MOST} chats are open. Close one to ask about something else.`, true); return; }
  const id = newId(); chats.set([...chats.value, { id, quote: s.text, line: s.line, page: s.page, turns: [], busy: true, bad: '' }]); shown.set(id); show(); void answer(id);
}
function close(id: string) {
  bridge.hush(id); const l = chats.value, i = l.findIndex((c) => c.id === id), rest = l.filter((c) => c.id !== id); chats.set(rest);
  if (shown.value === id) shown.set((rest[i] ?? rest.at(-1))?.id ?? '');
  if (!rest.length && ui.value.tab === 'chat') go({ tab: 'about' });
}

export function Chats() {
  const all = useCell(chats), at = useCell(shown), c = all.find((x) => x.id === at) ?? all[0], [text, setText] = useState(''), end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }); }, [c?.id, c?.turns.length, c?.turns.at(-1)?.text.length]);
  if (!c) return null;
  const send = () => { const t = text.trim(); if (!t || c.busy) return; setText(''); change(c.id, (x) => ({ turns: [...x.turns, { me: true, text: t }] })); void answer(c.id); };
  return <div className="chats">
    <div className="chat-tabs" role="group" aria-label="Open chats">{all.map((x) => <span key={x.id} className={cx('tag', x.id === c.id && 'on')}><button type="button" aria-pressed={x.id === c.id} title={x.quote} onClick={() => shown.set(x.id)}><span>{x.quote}</span></button><button type="button" aria-label={`Close the chat about ${x.quote.slice(0, 40)}`} title="Close. It is not kept anywhere." onClick={() => close(x.id)}><X size={13} /></button></span>)}</div>
    <blockquote>{c.quote}</blockquote>
    {c.turns.map((t, i) => (t.me ? <p key={i} className="asked">{t.text}</p> : <div key={i} className="reply">{t.text ? <p><Told text={t.text.replace(/\*\*/g, '')} /></p> : <p className="hint" role="status">Reading the story… The first answer can take a minute.</p>}{t.text && <small>This is only how {net.value.ai.explain || 'the model'} understands it, and it can be wrong. Check with the writer of the story.</small>}</div>))}
    {c.bad && <div className="ask-box"><p>{c.bad}</p><button type="button" className="btn" onClick={() => void answer(c.id)}><RotateCcw size={16} />Try again</button></div>}
    <div className="composer" ref={end}><Field className="draft" value={text} label="Ask more about it" onChange={setText} onEnter={send} />{c.busy ? <IconButton icon={Square} size={15} label="Stop the answer" onClick={() => bridge.hush(c.id)} /> : <IconButton icon={ArrowUp} label="Ask" disabled={!text.trim()} onClick={send} />}</div>
  </div>;
}
