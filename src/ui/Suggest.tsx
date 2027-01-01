// “Suggest”: the model of the server reads a page and proposes its title and its one line. An empty field gets it at once. Written words are replaced only when the writer says so.
import { Sparkles } from 'lucide-react';
import { detailsFor, readSum } from '../core/assistant.ts';
import { newId } from '../core/model.ts';
import { titleOf } from './Outline.tsx';
import { Cell, bridge, digest, edit, hasModel, kindOfPage, now, rowOf, toast, ui, useCell } from './store.ts';

type Words = 'title' | 'hook';
interface Idea { /** The question that is not answered yet. */ busy?: string; title?: string; hook?: string }
const ideas = new Cell<Record<string, Idea>>({});
const keep = (page: string, v: Idea = {}) => { const { [page]: _, ...rest } = ideas.value; ideas.set(Object.keys(v).length ? { ...rest, [page]: v } : rest); };
/** What has a name of its own gets only a line: the model does not rename a character. */
const named = (kind: string) => ['character', 'location', 'term'].includes(kind);

async function suggest(page: string) {
  const d = now(), kind = kindOfPage(d, page), text = detailsFor(d, page, (p) => digest(p).text), busy = newId();
  if (!text) return toast('Nothing to read yet. Write the text of this page first.', true);
  if (!hasModel()) return;
  keep(page, { busy }); const mine = () => ideas.value[page]?.busy === busy;
  try {
    const got = readSum(await bridge.ask(busy, 'sum', { kind, text })), row = rowOf(now(), page); if (!mine()) return; keep(page); if (!row) return;
    const fresh = (['title', 'hook'] as const).filter((f) => got[f] && got[f] !== row[f].trim() && !(f === 'title' && named(kind))), pick = (l: Words[]): Idea => Object.fromEntries(l.map((f) => [f, got[f]])), empty = fresh.filter((f) => !row[f].trim()), written = fresh.filter((f) => row[f].trim());
    keep(page, pick(written));
    if (empty.length) { edit(page, pick(empty) as { title: string }); toast(`${empty.length > 1 ? 'The title and the summary were' : empty[0] === 'title' ? 'The title was' : 'The summary was'} filled in.`, false, true); }
    else if (!fresh.length) toast('The model has nothing else to propose.');
    else if (ui.value.page !== page) toast(`A suggestion waits on “${titleOf(row)}”.`);
  } catch (e) { if (!mine()) return; keep(page); toast(/\b404\b/.test((e as Error).message) ? 'The server is too old for this. Update Intrigue there first.' : (e as Error).message, true); }
}

export function SuggestButton({ id }: { id: string }) {
  const { busy } = useCell(ideas)[id] ?? {}, what = named(kindOfPage(now(), id)) ? 'a summary in one line' : 'a title and a summary in one line';
  return <button title={busy ? 'Stop reading' : `The model reads this page and proposes ${what}`} onClick={() => { if (busy) { bridge.hush(busy); keep(id); } else void suggest(id); }}><Sparkles size={15} />{busy ? 'Reading… Stop' : 'Suggest'}</button>;
}
/** The proposal for a field with words in it, right under them. */
export function Proposed({ id, field }: { id: string; field: Words }) {
  const idea = useCell(ideas)[id], text = idea?.[field]; if (!text) return null;
  const done = () => { const { [field]: _, ...rest } = idea; keep(id, rest); };
  return <div className="proposed" role="group" aria-label={`Suggested ${field === 'title' ? 'title' : 'summary'}`}><Sparkles size={15} /><p>{text}</p><span><button className="btn" onClick={() => { edit(id, { [field]: text } as { title: string }); done(); }}>Replace</button><button className="btn quiet" onClick={done}>Keep mine</button></span></div>;
}
