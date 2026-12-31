// Shows a text without an editor: reader, side panel, conflicts.
import { Fragment, useMemo, type CSSProperties, type ReactNode } from 'react';
import { CircleQuestionMark } from 'lucide-react';
import type { Json } from '../core/merge.ts';
import type { Comment, Data } from '../core/model.ts';
import type { finder } from '../core/names.ts';
import { Pic } from './bits.tsx';
import { useNames } from './Names.tsx';
import { Cell, prefs, useCell, useData } from './store.ts';

interface MarkJson { type: string; attrs?: Record<string, string | null> }
const style = (a: Record<string, unknown> = {}): CSSProperties | undefined => (a.textAlign ? { textAlign: a.textAlign as 'left' } : undefined);

type Find = ReturnType<typeof finder>;
/** The explanatory side notes of the writers. A small sign after the words; the note opens under their paragraph. */
export interface Whys { of(id: string): Comment | undefined; open(id: string): boolean; toggle(id: string): void }
/** Notes that somebody opened, or closed when all are open. */
export const flipped = new Cell<ReadonlySet<string>>(new Set());
export function useWhys(): Whys {
  const d = useData(), all = !!useCell(prefs).whys, set = useCell(flipped);
  return useMemo(() => ({ of: (id) => { const c = d.comments.get(id); return c?.why && !c.gone && c.text.trim() ? c : undefined; }, open: (id) => all !== set.has(id), toggle: (id) => { const s = new Set(set); if (!s.delete(id)) s.add(id); flipped.set(s); } }), [d.comments, all, set]);
}
const remarks = (n: Json) => ((n.marks ?? []) as MarkJson[]).filter((m) => m.type === 'remark').map((m) => String(m.attrs?.id));
/** The last block that has each note: words can go over several. */
function lastOf(blocks: Json[], whys: Whys): Map<string, Json> { const out = new Map<string, Json>(), visit = (n: Json) => { for (const c of n.content ?? []) if (c.text === undefined) visit(c); else for (const id of remarks(c)) if (whys.of(id)) out.set(id, n); }; blocks.forEach(visit); return out; }
/** What a block needs to draw its texts. */
interface With { d: Data; find?: Find; whys?: Whys; last?: Map<string, Json> }
/** The names in it open a card: see Names.tsx. */
function named(text: string, find?: Find): ReactNode {
  const l = find?.(text) ?? []; if (!l.length) return text;
  return [...l.map((x, i) => <span key={i}>{text.slice(l[i - 1]?.to ?? 0, x.from)}<span role="button" tabIndex={0} className="named" data-sheet={x.sheet}>{text.slice(x.from, x.to)}</span></span>), text.slice(l.at(-1)!.to)];
}
function inline(n: Json, k: number, find?: Find): ReactNode {
  if (n.type === 'hardBreak') return <br key={k} />;
  const marks = (n.marks ?? []) as MarkJson[]; let out: ReactNode = named(n.text ?? '', marks.some((m) => m.type === 'link') ? undefined : find);
  for (const m of marks) {
    const a = m.attrs ?? {};
    if (m.type === 'bold') out = <strong>{out}</strong>;
    else if (m.type === 'italic') out = <em>{out}</em>;
    else if (m.type === 'underline') out = <u>{out}</u>;
    else if (m.type === 'strike') out = <s>{out}</s>;
    else if (m.type === 'link' && /^(https?|mailto):/i.test(a.href ?? '')) out = <a href={a.href!} target="_blank" rel="noopener">{out}</a>;
    else if (m.type === 'textStyle') out = <span style={{ fontFamily: a.fontFamily ?? undefined, fontSize: a.fontSize ?? undefined, color: a.color ?? undefined, backgroundColor: a.backgroundColor ?? undefined }}>{out}</span>;
  }
  return <span key={k}>{out}</span>;
}
/** Plain words of the story, with the names in them. */
export function Told({ text }: { text: string }) { return named(text, useNames()); }
export const whenLabel = (d: Data, ids: string[]) => { const l = ids.map((id) => d.options.get(id)).filter((o) => o && !o.gone).map((o) => o!.label || 'an answer'); return l.length ? `If: ${l.join(' or ')}` : 'Always'; };

function block(n: Json, k: number, w: With): ReactNode {
  const own = [...(w.last ?? [])].filter(([, b]) => b === n).map(([id]) => id), body = plain(n, k, w, own), open = own.filter((id) => w.whys!.open(id)); if (!open.length) return body;
  return <Fragment key={k}>{body}{open.map((id) => <aside key={id} className="why-note"><p>{named(w.whys!.of(id)!.text, w.find)}</p></aside>)}</Fragment>;
}
function plain(n: Json, k: number, w: With, own: string[]): ReactNode {
  const { d, find, whys } = w, all = n.content ?? [], a = n.attrs ?? {}, kids = () => all.map((c, i) => block(c, i, w)), ends = new Map(own.map((id) => [id, all.findLastIndex((c) => remarks(c).includes(id))]));
  const text = () => all.map((c, i) => { const t = inline(c, i, find), here = own.filter((id) => ends.get(id) === i), told = whys && remarks(c).some((id) => whys.of(id)); return told ? <span key={i} className="told">{t}{here.map((id) => <button key={id} type="button" className="why-at" aria-expanded={whys.open(id)} aria-label={`Why: ${whys.of(id)!.quote}`} title="The writers explain this" onClick={() => whys.toggle(id)}><CircleQuestionMark size={16} strokeWidth={2} /></button>)}</span> : t; });
  switch (n.type) {
    case 'heading': { const H = `h${Math.min(4, Number(a.level ?? 1) + 1)}` as 'h2'; return <H key={k} style={style(a)}>{text()}</H>; }
    case 'paragraph': return <p key={k} style={style(a)}>{n.content ? text() : <br />}</p>;
    case 'speech': return <div key={k} className="speech"><b>{named(String(a.who || ''), find)}</b><p>{text()}</p></div>;
    case 'blockquote': return <blockquote key={k}>{kids()}</blockquote>;
    case 'bulletList': return <ul key={k}>{kids()}</ul>;
    case 'orderedList': return <ol key={k} start={Number(a.start ?? 1)}>{kids()}</ol>;
    case 'listItem': return <li key={k}>{kids()}</li>;
    case 'horizontalRule': return <hr key={k} />;
    case 'picture': return <figure key={k}><Pic file={String(a.file)} kind={String(a.kind)} text={String(a.text ?? '')} />{a.text ? <figcaption>{String(a.text)}</figcaption> : null}</figure>;
    case 'variant': return <section key={k} className="variant"><span className="when">{whenLabel(d, (a.when as string[]) ?? [])}</span>{kids()}</section>;
    default: return null;
  }
}
export const Prose = ({ blocks, data, className, find, whys }: { blocks: Json[]; data: Data; className?: string; /** Finds the names to open. */ find?: Find; whys?: Whys }) => { const w: With = { d: data, find, whys, last: whys && lastOf(blocks, whys) }; return <div className={`prose ${className ?? ''}`}>{blocks.map((b, i) => block(b, i, w))}</div>; };
