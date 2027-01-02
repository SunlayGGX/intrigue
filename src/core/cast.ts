// Who is there, and where. A page only says what changes in its characters: everybody else stays from the page before,
// along the way that the player takes. Locations never go on to the next page.
import { plays } from './flow.ts';
import { called } from './names.ts';
import { chaptersOf, contextOf, linkTo, optionsOf, pageOf, scenesIn, scenesOf, sectionsIn, sheetsOf, type Data, type Move, type PageRow, type Scene, type Sheet } from './model.ts';

/** A character comes or goes, at a moment of the story. */
interface Turn { at: number; here: boolean; scene?: Scene }
interface Line { /** Pages in the order of the story, each with the moment it starts. */ at: Map<string, number>; turns: Map<string, Turn[]> }
const lines = new WeakMap<Data, Map<string, Line>>();
function lineOf(d: Data, story: string): Line {
  const known = lines.get(d) ?? new Map<string, Line>(); lines.set(d, known);
  let line = known.get(story); if (line) return line;
  known.set(story, line = { at: new Map(), turns: new Map() }); const { at, turns } = line; let n = 0;
  const visit = (p: PageRow, scene?: Scene, inside?: () => void) => {
    at.set(p.id, ++n);
    const moves = Object.entries(p).filter(([k, v]) => v && k[0] === '@'), turn = (k: string, here: boolean) => { const id = k.slice(1); turns.set(id, [...(turns.get(id) ?? []), { at: n, here, scene }]); };
    for (const [k, v] of moves) turn(k, v !== 'out');
    inside?.(); n++;
    for (const [k, v] of moves) if (v === 'last') turn(k, false);
  };
  const sections = (chapter?: string) => { for (const s of sectionsIn(d, story, chapter)) visit(s, undefined, () => { for (const x of scenesIn(d, s.id)) visit(x, x); }); };
  for (const c of contextOf(d, story)) visit(c);
  sections(); for (const c of chaptersOf(d, story)) visit(c, undefined, () => sections(c.id));
  return line;
}

/** Every set of answers a player can have given, among the choices that these conditions depend on. Null: too many to tell. */
function worlds(d: Data, line: Line, conditions: string[][]): Set<string>[] | null {
  const choices = new Set<string>(), add = (ids: string[]) => { for (const id of ids) { const o = d.options.get(id); if (o && !o.gone && line.at.has(o.scene) && !choices.has(o.scene)) { choices.add(o.scene); add(d.scenes.get(o.scene)!.onlyIf); } } };
  conditions.forEach(add);
  let out = [new Set<string>()];
  for (const c of [...choices].sort((a, b) => line.at.get(a)! - line.at.get(b)!)) {
    const s = d.scenes.get(c)!;
    out = out.flatMap((w) => (s.cut !== 'cut' && plays(d, s.onlyIf, w) ? optionsOf(d, c).map((o) => new Set([...w, o.id])) : [w]));
    if (out.length > 500) return null;
  }
  return out;
}

/** Yes, no, or the answers of the player that bring the character here. An empty list: it takes more than one choice. */
type Here = boolean | string[];
function hereAt(d: Data, line: Line, who: string, at: number, scene?: Scene): Here {
  // What happens in a cut scene or in an ending changes nothing after it.
  const turns = (line.turns.get(who) ?? []).filter((t) => t.at <= at && (!t.scene || t.scene.id === scene?.id || (t.scene.cut !== 'cut' && t.scene.kind !== 'ending')));
  if (!turns.length) return false;
  const own = scene?.onlyIf ?? [], all = worlds(d, line, [own, ...turns.map((t) => t.scene?.onlyIf ?? [])]);
  if (!all) return [];
  const ways = all.filter((w) => plays(d, own, w)), last = (w: Set<string> | null) => turns.filter((t) => !w || !t.scene || plays(d, t.scene.onlyIf, w)).at(-1)?.here ?? false;
  if (!ways.length) return last(null); // no player gets here: as if there were no choices
  const yes = ways.filter(last), no = ways.filter((w) => !last(w));
  if (!no.length || !yes.length) return !no.length;
  for (const c of new Set(yes.flatMap((w) => [...w]).map((o) => d.options.get(o)!.scene))) {
    const picks = optionsOf(d, c).map((o) => o.id).filter((o) => yes.some((w) => w.has(o)));
    if (yes.every((w) => picks.some((o) => w.has(o))) && !no.some((w) => picks.some((o) => w.has(o)))) return picks;
  }
  return [];
}

export interface There { who: Sheet; here: boolean; /** Was there before this page. */ before: boolean; /** Only after these answers; empty when more than one choice decides. */ when?: string[]; /** What the page itself says. */ move?: Move }
/** The characters of a chapter or section when it starts, or of a scene. Also the ones who are gone from here on. */
export function castAt(d: Data, id: string): There[] {
  const p = pageOf(d, id); if (!p) return []; const line = lineOf(d, p.story), at = line.at.get(id); if (!at) return [];
  return sheetsOf(d, p.story, 'character').flatMap((who) => {
    const scene = d.scenes.get(id), here = hereAt(d, line, who.id, at, scene), before = hereAt(d, line, who.id, at - 1, scene) !== false, move = p[linkTo(who.id)];
    return here !== false || (move && before) ? [{ who, here: here !== false, before, when: Array.isArray(here) ? here : undefined, move }] : [];
  });
}
/** Who can speak on a page: the characters who are there. A page that is not a part of the story has nobody in it: there it can be anybody. */
export function voicesOf(d: Data, page: string): Sheet[] {
  const p = pageOf(d, page); if (!p) return [];
  return (p.id === p.story || d.sheets.has(page) ? sheetsOf(d, p.story, 'character') : castAt(d, page).filter((x) => x.here).map((x) => x.who)).filter((s) => s.title);
}
/** Who speaks next: the one after the last of `spoken` in that list, round and round. While nobody is there: the ones who already speak. */
export function nextVoice(d: Data, page: string, spoken: string[]): string {
  const all = voicesOf(d, page), last = spoken.at(-1) ?? '', names = all.length ? all.map((s) => s.title.trim().toUpperCase()) : [...new Set(spoken)];
  const at = all.length ? all.findIndex((s) => s.id === called(d, s.story, 'character', last)) : names.indexOf(last);
  return names[(at + 1) % names.length] ?? '';
}
/** What a page has to say so that `to` is true for a sheet: nothing, if it already is without a word. */
export function moveFor(d: Data, page: string, sheet: string, to: Move): Move | undefined {
  if (to === 'last' || d.sheets.get(sheet)?.kind !== 'character') return to === 'out' ? undefined : to;
  const line = lineOf(d, pageOf(d, page)!.story), before = hereAt(d, line, sheet, line.at.get(page)! - 1, d.scenes.get(page));
  return before === (to === 'in') ? undefined : to;
}
/** Where a page takes place. */
export const placesOf = (d: Data, id: string) => { const p = pageOf(d, id); return p ? sheetsOf(d, p.story, 'location').filter((s) => p[linkTo(s.id)]) : []; };
/** Is this character in the scene, or does the scene take place at this location? */
export function isThere(d: Data, sheet: string, scene: string): boolean {
  const s = d.scenes.get(scene); if (!s) return false; const line = lineOf(d, s.story), at = line.at.get(scene); if (!at) return false;
  return d.sheets.get(sheet)?.kind === 'location' ? !!s[linkTo(sheet)] : hereAt(d, line, sheet, at, s) !== false;
}
/** The pages that say something about a sheet, in the order of the story. */
export const linksOf = (d: Data, sheet: Sheet) => [...lineOf(d, sheet.story).at.keys()].map((id) => pageOf(d, id)!).filter((p) => p[linkTo(sheet.id)]);
/** Who and what else shows up in the scenes of a chapter or a section, each with its first scene there. */
export function later(d: Data, id: string): { sheet: Sheet; scene: Scene }[] {
  const p = pageOf(d, id); if (!p) return [];
  const known = new Set([...castAt(d, id).filter((x) => x.here).map((x) => x.who), ...placesOf(d, id)].map((s) => s.id)), scenes = scenesOf(d, id).filter((s) => s.cut !== 'cut');
  return [...sheetsOf(d, p.story, 'character'), ...sheetsOf(d, p.story, 'location')].filter((s) => !known.has(s.id)).flatMap((sheet) => { const scene = scenes.find((s) => isThere(d, sheet.id, s.id)); return scene ? [{ sheet, scene }] : []; });
}
