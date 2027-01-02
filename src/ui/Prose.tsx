// Shows a text without an editor: reader, side panel, conflicts.
import { Fragment, useMemo, type CSSProperties, type ReactNode } from 'react';
import { CircleQuestionMark } from 'lucide-react';
import type { Json } from '../core/merge.ts';
import { whysAt, type Comment, type Data } from '../core/model.ts';
import { actsIn, locate } from '../core/text.ts';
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
    else if (m.type === 'act') out = <span className="act">{out}</span>;
    else if (m.type === 'link' && /^(https?|mailto):/i.test(a.href ?? '')) out = <a href={a.href!} target="_blank" rel="noopener">{out}</a>;
    else if (m.type === 'textStyle') out = <span style={{ fontFamily: a.fontFamily ?? undefined, fontSize: a.fontSize ?? undefined, color: a.color ?? undefined, backgroundColor: a.backgroundColor ?? undefined }}>{out}</span>;
  }
  return <span key={k}>{out}</span>;
}
const Sign = ({ c, whys }: { c: Comment; whys: Whys }) => <button type="button" className="why-at" aria-expanded={whys.open(c.id)} aria-label={`Why: ${c.quote}`} title="The writers explain this" onClick={() => whys.toggle(c.id)}><CircleQuestionMark size={16} strokeWidth={2} /></button>;
/** Plain words of the story, with the names in them. `of`: the row and the field they are from, as in “id.hook”; what the writers explain about them is then there too, at the end if the words have changed. `bare`: it is a name, so there are no others in it. `apart`: the explanations are somewhere else, see Whys. */
export function Told({ text, of, bare, apart }: { text: string; of?: string; bare?: boolean; apart?: boolean }) {
  const all = useNames(), whys = useWhys(), d = useData(), find = bare ? undefined : all; if (!of) return named(text, find);
  const notes = whysAt(d, of).filter((c) => whys.of(c.id)).map((c) => ({ c, at: locate(text, c.quote ?? '', c.nth) ?? [text.length, text.length] })), cuts = [...new Set([0, ...notes.flatMap((n) => n.at), text.length])].sort((a, b) => a - b);
  return <span data-field={of}>{cuts.slice(1).map((z, i) => <Fragment key={i}>{notes.some((n) => n.at[0] <= cuts[i] && n.at[1] >= z) ? <span className="told">{named(text.slice(cuts[i], z), find)}</span> : named(text.slice(cuts[i], z), find)}{!apart && notes.filter((n) => n.at[1] === z).map((n) => <Sign key={n.c.id} c={n.c} whys={whys} />)}</Fragment>)}
    {!apart && notes.map(({ c }) => whys.open(c.id) && <span key={c.id} role="note" className="why-note"><Told text={c.text} of={`${c.id}.text`} /></span>)}</span>;
}
/** The explanations of words that are on buttons or on tags, next to them. */
export function Explained({ of }: { of: string[] }) {
  const d = useData(), whys = useWhys(), l = of.flatMap((x) => whysAt(d, x)).filter((c) => whys.of(c.id)); if (!l.length) return null;
  return <div className="explained-by">{l.map((c) => <Fragment key={c.id}><Sign c={c} whys={whys} />{whys.open(c.id) && <aside className="why-note"><b>{c.quote}</b><p><Told text={c.text} of={`${c.id}.text`} /></p></aside>}</Fragment>)}</div>;
}
export const whenLabel = (d: Data, ids: string[]) => { const l = ids.map((id) => d.options.get(id)).filter((o) => o && !o.gone).map((o) => o!.label || 'an answer'); return l.length ? `If: ${l.join(' or ')}` : 'Always'; };

/** A line of dialogue, with what is done while it is said cut out and marked, see actsIn. */
function withActs(line: Json[]): Json[] {
  const acts = actsIn(line.map((c) => c.text ?? '\n').join('')); let n = 0; if (!acts.length) return line;
  return line.flatMap((c) => {
    const from = n, t = c.text ?? '\n', to = n += t.length, cuts = [...new Set([from, ...acts.flatMap((a) => [a.from, a.to]).filter((x) => x > from && x < to), to])];
    return c.text === undefined ? [c] : cuts.slice(1).map((z, i) => ({ ...c, text: t.slice(cuts[i] - from, z - from), ...(acts.some((a) => a.from <= cuts[i] && a.to >= z) && { marks: [...(c.marks ?? []), { type: 'act' }] }) }));
  });
}
function block(n: Json, k: number, w: With): ReactNode {
  const own = [...(w.last ?? [])].filter(([, b]) => b === n).map(([id]) => id), body = plain(n, k, w, own), open = own.filter((id) => w.whys!.open(id)); if (!open.length) return body;
  return <Fragment key={k}>{body}{open.map((id) => <aside key={id} className="why-note"><p><Told text={w.whys!.of(id)!.text} of={`${id}.text`} /></p></aside>)}</Fragment>;
}
function plain(n: Json, k: number, w: With, own: string[]): ReactNode {
  const { d, find, whys } = w, all = n.type === 'speech' ? withActs(n.content ?? []) : n.content ?? [], a = n.attrs ?? {}, kids = () => all.map((c, i) => block(c, i, w)), ends = new Map(own.map((id) => [id, all.findLastIndex((c) => remarks(c).includes(id))]));
  const text = () => all.map((c, i) => { const t = inline(c, i, find), here = own.filter((id) => ends.get(id) === i), told = whys && remarks(c).some((id) => whys.of(id)); return told ? <span key={i} className="told">{t}{here.map((id) => <Sign key={id} c={whys.of(id)!} whys={whys} />)}</span> : t; });
  switch (n.type) {
    case 'heading': { const H = `h${Math.min(4, Number(a.level ?? 1) + 1)}` as 'h2'; return <H key={k} style={style(a)}>{text()}</H>; }
    case 'paragraph': return <p key={k} style={style(a)}>{n.content ? text() : <br />}</p>;
    case 'speech': return !all.length ? null : a.act ? <p key={k} className="speech act-line" data-who="" data-act="">{text()}</p> : <div key={k} className="speech" data-who={String(a.who || '')}><b>{named(String(a.who || ''), find)}</b><p>{text()}</p></div>;
    case 'blockquote': return <blockquote key={k}>{kids()}</blockquote>;
    case 'bulletList': return <ul key={k}>{kids()}</ul>;
    case 'orderedList': return <ol key={k} start={Number(a.start ?? 1)}>{kids()}</ol>;
    case 'listItem': return <li key={k}>{kids()}</li>;
    case 'horizontalRule': return <hr key={k} />;
    case 'picture': return <figure key={k}><Pic file={String(a.file)} kind={String(a.kind)} text={String(a.text ?? '')} />{a.text ? <figcaption><Told text={String(a.text)} of={`${a.file}.text`} /></figcaption> : null}</figure>;
    case 'variant': return <section key={k} className="variant"><span className="when">{whenLabel(d, (a.when as string[]) ?? [])}</span>{kids()}</section>;
    default: return null;
  }
}
export const Prose = ({ blocks, data, className, find, whys }: { blocks: Json[]; data: Data; className?: string; /** Finds the names to open. */ find?: Find; whys?: Whys }) => { const w: With = { d: data, find, whys, last: whys && lastOf(blocks, whys) }; return <div className={`prose ${className ?? ''}`}>{blocks.map((b, i) => block(b, i, w))}</div>; };
