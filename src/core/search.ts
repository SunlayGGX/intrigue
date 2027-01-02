import { RANKS, inspirationsOf, itemsOf, isLive, pageOf, partsOf, type Data } from './model.ts';
import { fold } from './text.ts';

export type HitKind = 'story' | 'context' | 'chapter' | 'section' | 'scene' | 'character' | 'location' | 'monster' | 'term' | 'side' | 'choice' | 'note' | 'picture' | 'comment' | 'why';
export interface Hit { kind: HitKind; id: string; story: string; /** The page to open. */ page: string; title: string; /** The words around the match, and where the match is in them. */ line: string; marks: [number, number][]; score: number }

const spots = (s: string, terms: string[]) => { const f = fold(s), out: [number, number][] = []; for (const t of terms) for (let i = f.indexOf(t); i >= 0; i = f.indexOf(t, i + t.length)) out.push([i, i + t.length]); return out.sort((a, b) => a[0] - b[0]); };

/** Finds every word of `query`, in any order, without caring about accents or capitals. `text` gives the words of a page. */
export function search(d: Data, query: string, text: (id: string) => string, story: string, limit = 60): Hit[] {
  const terms = [...new Set(fold(query).split(/\s+/).filter(Boolean))], hits: Hit[] = [];
  if (!terms.length) return hits;
  const name = (id: string) => pageOf(d, id)?.title || 'Untitled';
  const add = (kind: HitKind, id: string, of: string, page: string, title: string, parts: string[], weight: number) => {
    if (!isLive(d, page)) return;
    const all = fold([title, ...parts].join('\n'));
    if (!terms.every((t) => all.includes(t))) return;
    const inTitle = terms.filter((t) => fold(title).includes(t)).length, from = parts.find((p) => spots(p, terms).length) ?? parts.find(Boolean) ?? '';
    const flat = from.replace(/\s/g, ' '), first = spots(flat, terms)[0]?.[0] ?? 0, start = first > 50 ? flat.indexOf(' ', first - 40) + 1 : 0, line = (start ? '…' : '') + flat.slice(start, start + 150) + (flat.length > start + 150 ? '…' : '');
    hits.push({ kind, id, story: of, page, title, line, marks: spots(line, terms), score: weight + inTitle * 10 + (of === story ? 5 : 0) });
  };
  const web = (id: string) => inspirationsOf(d, id).map((x) => x.label || x.url);
  for (const s of d.stories.values()) add('story', s.id, s.id, s.id, s.title || 'Untitled', [s.hook, text(s.id), ...web(s.id)], 4);
  for (const c of d.chapters.values()) add(c.before ? 'context' : 'chapter', c.id, c.story, c.id, c.title || (c.before ? 'Before the story' : 'Untitled'), [c.hook, text(c.id), ...web(c.id)], 4);
  for (const s of d.sections.values()) add('section', s.id, s.story, s.id, s.title || 'Untitled', [s.hook, text(s.id), ...web(s.id)], 4);
  for (const s of d.scenes.values()) add('scene', s.id, s.story, s.id, s.title || 'Untitled', [s.hook, s.why ?? '', ...itemsOf(d, s.id).map((x) => x.label + (x.tutorial ? ', with a tutorial' : '')), s.tags.join(', '), text(s.id), s.ask ?? '', ...web(s.id)], 5);
  for (const s of d.sheets.values()) add(s.kind === 'note' ? 'side' : s.kind, s.id, s.story, s.id, s.title || 'Untitled', [s.hook, s.kind === 'monster' ? RANKS[s.rank ?? 'normal'] : '', s.quote ?? '', (s.aka ?? []).join(', '), (s.titles ?? []).join(', '), (s.tags ?? []).join(', '), ...itemsOf(d, s.id).map((f) => [f.label, f.detail].filter(Boolean).join(': ')), text(s.id), ...partsOf(d, s.id).map((p) => text(p.id).trim() && `${p.title}: ${text(p.id)}`), ...web(s.id)], 6);
  for (const o of d.options.values()) if (!o.gone) add('choice', o.id, o.story, o.scene, o.label, [o.effect], 3);
  for (const p of d.pins.values()) if (!p.gone && p.text) add(p.kind === 'note' ? 'note' : 'picture', p.id, p.story, p.on, name(p.on), [p.text], 2);
  for (const c of d.comments.values()) if (!c.gone) add(c.why ? 'why' : 'comment', c.id, c.story, c.on, name(c.on), c.why ? [c.text, c.quote ?? ''] : [`${c.by}: ${c.text}`], c.why ? 3 : 1);
  return hits.sort((a, b) => b.score - a.score).slice(0, limit);
}
