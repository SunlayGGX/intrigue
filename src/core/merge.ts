// Bringing back together what two people wrote while they could not see each other.
// Yjs already merges every keystroke; this module looks at the result as a person would: `base` is the last state both
// sides had, `mine` the offline copy, `theirs` the server. Where both changed the same words, the server's version is
// shown and both are kept in a row of `conflicts`, for somebody to choose.
import * as Y from 'yjs';
import type { Schema } from '@tiptap/pm/model';
import { updateYFragment, yXmlFragmentToProsemirrorJSON, initProseMirrorDoc } from '@tiptap/y-tiptap';
import { TABLES, around, hasBody, insert, patch, readAll, same, bodyOf, type Conflict, type Data, type Table } from './model.ts';
import { plainText } from './text.ts';

export interface Json { type?: string; attrs?: Record<string, unknown>; content?: Json[]; marks?: unknown[]; text?: string }

/** Pairs items of two lists, in order, for the highest total `like` (0 = never a pair, 1 = the same). */
function pairs<T>(a: T[], b: T[], like: (x: T, y: T) => number): [number, number][] {
  const out: [number, number][] = [], ka = a.map((x) => JSON.stringify(x)), kb = b.map((x) => JSON.stringify(x));
  let lo = 0, ea = a.length, eb = b.length;
  while (lo < ea && lo < eb && ka[lo] === kb[lo]) out.push([lo, lo++]);
  while (ea > lo && eb > lo && ka[ea - 1] === kb[eb - 1]) { ea--; eb--; }
  const n = ea - lo, m = eb - lo, w = m + 1, l = new Float32Array(n * m), t = new Float32Array((n + 1) * w);
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) {
    const v = (l[i * m + j] = ka[lo + i] === kb[lo + j] ? 1 : like(a[lo + i], b[lo + j]));
    t[i * w + j] = Math.max(v && t[(i + 1) * w + j + 1] + v, t[(i + 1) * w + j], t[i * w + j + 1]);
  }
  for (let i = 0, j = 0; i < n && j < m;) if (t[i * w + j] === t[(i + 1) * w + j]) i++; else if (t[i * w + j] === t[i * w + j + 1]) j++; else out.push([lo + i++, lo + j++]);
  for (let k = 0; ea + k < a.length; k++) out.push([ea + k, eb + k]);
  return out;
}

interface Merged<T> { out: T[]; clashes: number }
interface Rules<T> { like(x: T, y: T): number; /** The same item on the three sides. */ one(base: T, a: T, b: T): Merged<T>; /** A stretch changed by both. */ both(base: T[], a: T[], b: T[]): Merged<T> }
/** Three-way merge of lists. */
function merge3<T>(base: T[], a: T[], b: T[], rules: Rules<T>): Merged<T> {
  const ma = new Map(pairs(base, a, rules.like)), mb = new Map(pairs(base, b, rules.like)), out: T[] = [];
  let clashes = 0, i = 0, j = 0, k = 0;
  const add = (r: Merged<T>) => { out.push(...r.out); clashes += r.clashes; };
  const stretch = (ni: number, nj: number, nk: number) => {
    const o = base.slice(i, ni), x = a.slice(j, nj), y = b.slice(k, nk);
    if (same(x, y) || same(o, y)) out.push(...x); else if (same(o, x)) out.push(...y); else add(rules.both(o, x, y));
  };
  for (let n = 0; n < base.length; n++) {
    const x = ma.get(n), y = mb.get(n);
    if (x === undefined || y === undefined) continue;
    stretch(n, x, y); add(rules.one(base[n], a[x], b[y])); i = n + 1; j = x + 1; k = y + 1;
  }
  stretch(base.length, a.length, b.length);
  return { out, clashes };
}

/** How much two blocks have in common: the share of their words, under 1 so that a true copy always wins. */
function likeness(x: Json, y: Json): number {
  const list = (n: Json) => plainText(n).match(/[\p{L}\p{N}]+/gu) ?? [], a = list(x), b = list(y);
  if (!a.length && !b.length) return x.type === y.type && same(x.attrs?.file, y.attrs?.file) ? 0.9 : 0;
  const n = new Map<string, number>(); let common = 0;
  for (const w of a) n.set(w, (n.get(w) ?? 0) + 1);
  for (const w of b) { const c = n.get(w) ?? 0; if (c) { common++; n.set(w, c - 1); } }
  const share = (2 * common) / (a.length + b.length);
  return share >= 0.4 ? share * 0.95 : 0;
}

type Side = 'mine' | 'theirs';
/** Runs of text cut into words, so that two edits in one paragraph can both stay. */
const words = (l: Json[]) => l.flatMap((n) => (n.text === undefined ? [n] : (n.text.match(/\s+|[\p{L}\p{N}_'’-]+|[^\s]/gu) ?? []).map((text) => ({ ...n, text }))));
function glue(l: Json[]): Json[] {
  const out: Json[] = [];
  for (const n of l) { const p = out.at(-1); if (n.text !== undefined && p?.text !== undefined && same(p.marks, n.marks)) out[out.length - 1] = { ...p, text: p.text + n.text }; else out.push(n); }
  return out;
}
function mergeNode(base: Json, a: Json, b: Json, prefer: Side): { node: Json; clashes: number } {
  if (same(a, b) || same(base, b)) return { node: a, clashes: 0 };
  if (same(base, a)) return { node: b, clashes: 0 };
  const lost = { node: prefer === 'mine' ? a : b, clashes: 1 }, pick = (f: (n: Json) => unknown) => (same(f(a), f(base)) ? b : same(f(b), f(base)) || same(f(a), f(b)) ? a : null);
  const shape = pick((n) => [n.type, n.attrs ?? null]);
  if (!shape || a.text !== undefined || b.text !== undefined || base.text !== undefined) return lost;
  const inline = [base, a, b].some((n) => n.content?.some((c) => c.text !== undefined)), kids = (n: Json) => (inline ? words(n.content ?? []) : n.content ?? []);
  const last = (x: Json[], y: Json[]): Merged<Json> => ({ out: prefer === 'mine' ? x : y, clashes: 1 });
  const one = (o: Json, x: Json, y: Json): Merged<Json> => { const r = mergeNode(o, x, y, prefer); return { out: [r.node], clashes: r.clashes }; };
  const r = merge3(kids(base), kids(a), kids(b), inline
    ? { like: () => 0, one, both: (_o, x, y) => last(x, y) }
    : { like: likeness, one, both: (o, x, y) => {
      // Two additions at the same place both stay; as many blocks on each side are compared one by one.
      if (!o.length) return { out: [...y, ...x], clashes: 0 };
      if (o.length !== x.length || o.length !== y.length) return last(x, y);
      const each = o.map((n, i) => one(n, x[i], y[i]));
      return { out: each.flatMap((e) => e.out), clashes: each.reduce((n, e) => n + e.clashes, 0) };
    } });
  const content = inline ? glue(r.out) : r.out;
  return { node: { ...(shape.type ? { type: shape.type } : {}), ...(shape.attrs ? { attrs: shape.attrs } : {}), ...(content.length ? { content } : {}) }, clashes: r.clashes };
}
export const mergeText = (base: Json, mine: Json, theirs: Json, prefer: Side = 'theirs') => { const r = mergeNode(base, mine, theirs, prefer); return { doc: r.node, clashes: r.clashes }; };

export const readBody = (f: Y.XmlFragment | undefined): Json => (f ? (yXmlFragmentToProsemirrorJSON(f) as Json) : { type: 'doc' });
/** Replaces a text, touching only what differs. */
export function writeBody(schema: Schema, f: Y.XmlFragment, json: Json) {
  const node = schema.nodeFromJSON(json.content?.length ? json : { type: 'doc', content: [{ type: 'paragraph' }] });
  updateYFragment(f.doc!, f, node, initProseMirrorDoc(f, schema).meta);
}

/** Fields that two people may change without anybody caring who was last. */
const QUIET = new Set(['ord', 'chapter', 'section', 'at', 'by', 'x', 'y', 'size', 'done']);

/** Merges the server's state into `mine`, and returns how many conflicts wait for a decision. */
export function mergeApart(schema: Schema, base: Y.Doc, mine: Y.Doc, theirs: Y.Doc, by: string): number {
  const B = readAll(base), M = readAll(mine), T = readAll(theirs), found: Omit<Conflict, 'id'>[] = [], bodies: { table: Table; id: string; doc: Json }[] = [];
  const at = Date.now(), note = (t: Table, row: { id: string; story: string }, field: string, m: unknown, th: unknown) => found.push({ story: row.story, table: t, row: row.id, field, mine: m, theirs: th, by, at });
  const row = (d: Data, t: Table, id: string) => d[t].get(id) as unknown as Record<string, unknown> | undefined;
  const text = (doc: Y.Doc, t: Table, id: string) => readBody(bodyOf(doc, t, id));
  for (const t of TABLES) {
    if (t === 'conflicts') continue;
    for (const id of M[t].keys()) {
      const m = row(M, t, id)!, th = row(T, t, id), b = row(B, t, id);
      if (!th || !b) continue;
      const who = { id, story: String(m.story) };
      let mineChanged = false, theirsChanged = false;
      for (const f of new Set([...Object.keys(m), ...Object.keys(th), ...Object.keys(b)])) {
        if (QUIET.has(f) || f === 'gone') continue;
        const cm = !same(m[f], b[f]), ct = !same(th[f], b[f]);
        mineChanged ||= cm; theirsChanged ||= ct;
        if (cm && ct && !same(m[f], th[f])) note(t, who, f, m[f] ?? null, th[f] ?? null);
      }
      if (hasBody(t)) {
        const bb = text(base, t, id), bm = text(mine, t, id), bt = text(theirs, t, id), cm = !same(bm, bb), ct = !same(bt, bb);
        mineChanged ||= cm; theirsChanged ||= ct;
        if (cm && ct && !same(bm, bt)) {
          const r = mergeText(bb, bm, bt);
          bodies.push({ table: t, id, doc: r.doc });
          if (r.clashes) note(t, who, 'body', mergeText(bb, bm, bt, 'mine').doc, r.doc);
        }
      }
      // One side deleted what the other was working on: keep it, and ask. For a chapter or a section, work on what is in it counts too.
      const inside = (d: Data) => (t === 'chapters' || t === 'sections') && (['sections', 'scenes'] as const).some((k) => [...d[k].values()].some((s) => !s.gone && !same({ ...s, ord: 0 }, { ...B[k].get(s.id), ord: 0 }) && around(d, s.id).some((p) => p.id === id)));
      if (m.gone && !b.gone && !th.gone && (theirsChanged || inside(T))) note(t, who, 'gone', m.gone, null);
      else if (th.gone && !b.gone && !m.gone && (mineChanged || inside(M))) note(t, who, 'gone', null, th.gone);
    }
  }
  Y.applyUpdate(mine, Y.encodeStateAsUpdate(theirs), 'server');
  mine.transact(() => {
    for (const c of found) {
      if (c.field === 'gone') patch(mine, c.table, c.row, { gone: undefined });
      else if (c.field !== 'body') patch(mine, c.table, c.row, { [c.field]: c.theirs ?? undefined });
      insert(mine, 'conflicts', c);
    }
    for (const b of bodies) { const f = bodyOf(mine, b.table, b.id); if (f && !same(readBody(f), b.doc)) writeBody(schema, f, b.doc); }
  }, 'merge');
  return found.length;
}

/** Settles a conflict with one of its two versions. Text written since the merge stays. */
export function settle(schema: Schema, doc: Y.Doc, c: Conflict, side: Side) {
  if (side === 'mine' || c.field === 'gone') {
    if (c.field === 'body') { const f = bodyOf(doc, c.table, c.row); if (f) writeBody(schema, f, mergeText(c.theirs as Json, readBody(f), c.mine as Json).doc); }
    else patch(doc, c.table, c.row, { [c.field]: c[side] ?? undefined });
  }
  patch(doc, 'conflicts', c.id, { gone: Date.now() });
}
