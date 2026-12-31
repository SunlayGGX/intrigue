import type { Json } from './merge.ts';

const LEAF = new Set(['paragraph', 'heading', 'speech']);
/** The words of a text, one block per line. */
export function plainText(n: Json): string {
  if (n.text !== undefined) return n.text;
  if (n.type === 'hardBreak') return '\n';
  if (n.type === 'picture') return `${n.attrs?.text ?? ''}\n`;
  const inner = (n.content ?? []).map(plainText).join('');
  return LEAF.has(n.type ?? '') ? `${n.attrs?.who ? `${n.attrs.who}: ` : ''}${inner}\n` : inner;
}
/** Nothing was written or placed in this text. */
export const isBlank = (n: Json) => !plainText(n).trim() && !JSON.stringify(n).includes('"picture"');
/** 1 scene, 2 scenes. */
export const many = (n: number, what: string) => `${n} ${what}${n === 1 ? '' : 's'}`;
export const countWords = (s: string) => s.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu)?.length ?? 0;
/** Options that a passage of this text depends on. */
export const optionsIn = (n: Json): string[] => [...(n.type === 'variant' ? (n.attrs?.when as string[]) ?? [] : []), ...(n.content ?? []).flatMap(optionsIn)];

/** Who has a line of dialogue in this text. */
export const speakers = (n: Json): string[] => [...new Set([...(n.type === 'speech' && n.attrs?.who ? [String(n.attrs.who)] : []), ...(n.content ?? []).flatMap(speakers)])];

/** A place in a text as a screen shows it: the words of the block, which one of the blocks with the same words, and how far in it. */
export interface Place { block: string; nth: number; at: number }
/** Ties `id` to the words between two places, as a comment does. Null when they are not in this text any more. */
export function anchor(doc: Json, id: string, from: Place, to: Place): Json | null {
  const blocks: Json[] = [], out = structuredClone(doc), words = (b: Json) => (b.content ?? []).map((n) => n.text ?? '').join('');
  const visit = (n: Json) => { if (LEAF.has(n.type ?? '')) blocks.push(n); else n.content?.forEach(visit); }; visit(out);
  const find = (p: Place) => { const l = blocks.flatMap((b, i) => (words(b) === p.block ? [i] : [])); return l[p.nth] ?? l[0] ?? -1; }, first = find(from), last = find(to);
  if (first < 0 || last < first || (first === last && to.at <= from.at)) return null;
  for (let i = first; i <= last; i++) {
    const a = i === first ? from.at : 0, z = i === last ? to.at : Infinity; let n = 0;
    blocks[i].content = blocks[i].content?.flatMap((t) => {
      if (t.text === undefined) return [t];
      const start = n, cut = [a, z].map((x) => Math.max(0, Math.min(t.text!.length, x - start))); n += t.text.length;
      return [t.text.slice(0, cut[0]), t.text.slice(cut[0], cut[1]), t.text.slice(cut[1])].flatMap((text, k) => (text ? [{ ...t, text, ...(k === 1 && { marks: [...(t.marks ?? []), { type: 'remark', attrs: { id } }] }) }] : []));
    });
  }
  return out;
}

/** Reading time, in minutes: 200 words a minute, and ten seconds to look at a picture. */
export const minutes = (words: number, pictures = 0) => words / 200 + pictures / 6;
export const minutesLabel = (m: number) => (m < 1 ? 'under a minute' : `${Math.round(m)} min`);

/**
 * Cuts a text into screens that read in a breath: about 70 words, never inside a block, a heading always with what
 * follows it, a picture on its own.
 */
export function screens(doc: Json, max = 70): Json[][] {
  const out: Json[][] = [];
  let now: Json[] = [], n = 0;
  const flush = () => { if (now.length) out.push(now); now = []; n = 0; };
  for (const b of doc.content ?? []) {
    const w = countWords(plainText(b));
    if (b.type === 'picture') { flush(); out.push([b]); continue; }
    if (!w && b.type !== 'horizontalRule') continue;
    if (b.type === 'horizontalRule') { flush(); continue; }
    if (b.type === 'heading' ? n > 0 : n && n + w > max && now.at(-1)?.type !== 'heading') flush();
    now.push(b); n += w;
  }
  flush();
  return out;
}

/** Same length as the input, without accents or capitals, so that places found in it are places in the original. */
export const fold = (s: string) => s.replace(/[^\u0000-\u007f]/g, (c) => c.normalize('NFD')[0]).toLowerCase().padEnd(s.length).slice(0, s.length);
