// Shows a text without an editor: reader, side panel, conflicts.
import type { CSSProperties, ReactNode } from 'react';
import type { Json } from '../core/merge.ts';
import type { Data } from '../core/model.ts';
import { Pic } from './bits.tsx';

interface MarkJson { type: string; attrs?: Record<string, string | null> }
const style = (a: Record<string, unknown> = {}): CSSProperties | undefined => (a.textAlign ? { textAlign: a.textAlign as 'left' } : undefined);

function inline(n: Json, k: number): ReactNode {
  if (n.type === 'hardBreak') return <br key={k} />;
  let out: ReactNode = n.text;
  for (const m of (n.marks ?? []) as MarkJson[]) {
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
export const whenLabel = (d: Data, ids: string[]) => { const l = ids.map((id) => d.options.get(id)).filter((o) => o && !o.gone).map((o) => o!.label || 'an answer'); return l.length ? `If: ${l.join(' or ')}` : 'Always'; };

function block(n: Json, k: number, d: Data): ReactNode {
  const kids = () => (n.content ?? []).map((c, i) => block(c, i, d)), text = () => (n.content ?? []).map(inline), a = n.attrs ?? {};
  switch (n.type) {
    case 'heading': { const H = `h${Math.min(4, Number(a.level ?? 1) + 1)}` as 'h2'; return <H key={k} style={style(a)}>{text()}</H>; }
    case 'paragraph': return <p key={k} style={style(a)}>{n.content ? text() : <br />}</p>;
    case 'speech': return <div key={k} className="speech"><b>{String(a.who || '')}</b><p>{text()}</p></div>;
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
export const Prose = ({ blocks, data, className }: { blocks: Json[]; data: Data; className?: string }) => <div className={`prose ${className ?? ''}`}>{blocks.map((b, i) => block(b, i, data))}</div>;
