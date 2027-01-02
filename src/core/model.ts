// The shape of the shared data: one Yjs document, one root map per table, one Y.Map per row.
// Rows are never removed, only marked `gone`, so that a deletion can always be undone or argued about after a merge.
import * as Y from 'yjs';

export const TABLES = ['stories', 'chapters', 'sections', 'scenes', 'options', 'poles', 'sheets', 'parts', 'items', 'pins', 'inspirations', 'comments', 'conflicts'] as const;
export type Table = (typeof TABLES)[number];

interface Row { id: string; story: string; gone?: number }
/** What a page says about a character: comes and stays, is here for the last time, or is not here any more. A location only knows `in`. */
export type Move = 'in' | 'last' | 'out';
interface Page extends Row {
  title: string; hook: string; ord: number; cover?: string; at?: number; by?: string;
  /** One field for each character or location, so that two people can add different ones at the same time. */
  [link: `@${string}`]: Move | undefined;
}
/** The sheets that go by a name: it is found in every text. The first of them keeps a name that two kinds have. */
export const NAMED = ['character', 'location', 'monster', 'term'] as const;
export const hasName = (kind: string) => (NAMED as readonly string[]).includes(kind);
export const linkTo = (sheet: string) => `@${sheet}` as const;
export type Story = Page;
export interface Chapter extends Page { /** Not a real chapter: what happened before the story starts. It has no sections and no number. */ before?: boolean }
export interface Section extends Page { tint: number; /** None in stories from before chapters: such a section comes first. */ chapter?: string }
export interface Scene extends Page {
  section: string;
  /** `gap`: a hole in the story, still to be written. */
  kind: 'scene' | 'gap' | 'ending';
  need: 'must' | 'optional';
  cut: 'keep' | 'maybe' | 'cut';
  /** The tentpole this scene holds up. */
  pole?: string;
  /** Tension, 1 to 5. */
  heat: number;
  tags: string[];
  /** Why it matters, in one line. */
  why?: string;
  /** The question put to the player; the answers are the rows of `options`. */
  ask?: string;
  /** Options that lead here. Several of one choice: any of them. Several choices: one of each. */
  onlyIf: string[];
}
/** How dangerous a monster is. */
export const RANKS = { boss: 'BOSS', foe: 'FOE', normal: 'Normal' } as const;
/** What is true for the whole story: somebody, some place, a monster, a word that the team gave a meaning to, or a side note such as what the group is after. */
export interface Sheet extends Page { kind: (typeof NAMED)[number] | 'note'; tint: number; /** Of a location: town, dungeon, safe area… Of a monster: beast, undead… */ tags?: string[]; /** Of a monster. None: normal. */ rank?: keyof typeof RANKS; /** Of a character: pseudonyms, nicknames, false names. Of a word or a monster: its other forms. */ aka?: string[]; /** Of a character: “Keeper of the line”… */ titles?: string[]; /** Something that only this character would say. */ quote?: string }
/** One subject of a character: looks, voice, habits… It has its own text, and the characters without it do not show it. */
export interface Part extends Row { on: string; title: string; ord: number; at?: number; by?: string }
/** A short line on a page: something to find in a location, such as a save point, something that the player learns in a scene, or what is known of a character, such as their age. */
export interface ListItem extends Row { on: string; label: string; detail: string; ord: number; /** What the player learns comes with a tutorial. */ tutorial?: boolean }
export interface Option extends Row { scene: string; label: string; effect: string; ord: number }
export interface Pole extends Row { name: string; at: number; help: string }
export type Job = 'all' | 'art' | 'level' | 'sound';
export interface Pin extends Row {
  on: string; kind: 'image' | 'video' | 'note'; text: string; job: Job; ord: number; by: string; at: number;
  file?: string; w?: number; h?: number;
  /** Place on the free board, once somebody moved it. */
  x?: number; y?: number; size?: number;
}
/** Something on the web that inspires a page: a link, or a video that plays in the app, from and to these seconds. */
export interface Inspiration extends Row { on: string; url: string; label: string; ord: number; by: string; at: number; /** The picture of a video, kept with the story. */ file?: string; /** A video that is only shown as a link. */ plain?: boolean; from?: number; to?: number; loop?: boolean }
/** What people say about a page. With `why`: not a remark but an explanation by the writers, of what is behind these words. */
export interface Comment extends Row { why?: boolean; /** The words are not in the text of the page but in one of its lines: the row and the field, as in “id.hook”. `nth`: which time that they come there. */ field?: string; nth?: number; on: string; by: string; color: string; at: number; text: string; re?: string; quote?: string; pin?: string; done?: boolean }
export interface Conflict extends Row { table: Table; row: string; field: string; mine: unknown; theirs: unknown; by: string; at: number }
export interface Rows { stories: Story; chapters: Chapter; sections: Section; scenes: Scene; options: Option; poles: Pole; sheets: Sheet; parts: Part; items: ListItem; pins: Pin; inspirations: Inspiration; comments: Comment; conflicts: Conflict }
export type Data = { [T in Table]: Map<string, Rows[T]> };

export const JOBS: Record<Job, string> = { all: 'Everyone', art: 'Art', level: 'Level design', sound: 'Sound' };
/** The tables of pages, from the largest to the smallest: a story has chapters, of sections, of scenes. Then its sheets. Their rows have a rich text `body`. */
export const PAGES = ['stories', 'chapters', 'sections', 'scenes', 'sheets'] as const;
/** Every table whose rows have such a text. */
export const TEXTS = [...PAGES, 'parts'] as const;
export const hasBody = (t: Table) => (TEXTS as readonly Table[]).includes(t);

export const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => 'abcdefghijklmnopqrstuvwxyz234567'[b & 31]).join('');
export const table = (doc: Y.Doc, t: Table) => doc.getMap<Y.Map<unknown>>(t);
export const bodyOf = (doc: Y.Doc, t: Table, id: string) => table(doc, t).get(id)?.get('body') as Y.XmlFragment | undefined;

export function insert<T extends Table>(doc: Y.Doc, t: T, row: Omit<Rows[T], 'id'> & { id?: string }): string {
  const id = row.id ?? newId(), m = new Y.Map<unknown>();
  for (const [k, v] of Object.entries(row)) if (v !== undefined && k !== 'id') m.set(k, v);
  if (hasBody(t)) m.set('body', new Y.XmlFragment());
  table(doc, t).set(id, m);
  return id;
}
/** Writes the fields that really change; `undefined` removes a field. */
export function patch<T extends Table>(doc: Y.Doc, t: T, id: string, p: Partial<Rows[T]>) {
  const m = table(doc, t).get(id);
  if (m) for (const [k, v] of Object.entries(p)) if (v === undefined) { if (m.has(k)) m.delete(k); } else if (!same(m.get(k), v)) m.set(k, v);
}
export const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);

export function plain<T extends Table>(id: string, m: Y.Map<unknown>): Rows[T] {
  const o: Record<string, unknown> = { id };
  for (const [k, v] of m.entries()) if (k !== 'body') o[k] = v;
  return o as unknown as Rows[T];
}
export const emptyData = () => Object.fromEntries(TABLES.map((t) => [t, new Map()])) as unknown as Data;
export function readAll(doc: Y.Doc): Data {
  const d = emptyData();
  for (const t of TABLES) for (const [id, m] of table(doc, t)) (d[t] as Map<string, unknown>).set(id, plain(id, m));
  return d;
}

const byOrd = (a: { ord: number; id: string }, b: { ord: number; id: string }) => a.ord - b.ord || (a.id < b.id ? -1 : 1);
const list = <R extends Row>(m: Map<string, R>, keep: (r: R) => boolean) => [...m.values()].filter((r) => !r.gone && keep(r));
export const storiesOf = (d: Data) => list(d.stories, () => true).sort(byOrd);
export const chaptersOf = (d: Data, story: string) => list(d.chapters, (c) => c.story === story && !c.before).sort(byOrd);
/** What happened before the story: one page, or several if two people wrote one while apart. */
export const contextOf = (d: Data, story: string) => list(d.chapters, (c) => c.story === story && !!c.before).sort(byOrd);
const homeOf = (d: Data, s: Section) => (s.chapter && d.chapters.has(s.chapter) ? s.chapter : undefined);
/** The sections of a chapter, or those outside of any chapter. */
export const sectionsIn = (d: Data, story: string, chapter?: string) => list(d.sections, (s) => s.story === story && homeOf(d, s) === chapter).sort(byOrd);
/** Every section in the order of the story: first the ones without a chapter. */
export const sectionsOf = (d: Data, story: string) => [undefined, ...chaptersOf(d, story)].flatMap((c) => sectionsIn(d, story, c?.id));
export const scenesIn = (d: Data, section: string) => list(d.scenes, (s) => s.section === section).sort(byOrd);
/** Every scene of a story, a chapter or a section, in order. */
export function scenesOf(d: Data, id: string): Scene[] {
  const c = d.chapters.get(id);
  return d.sections.has(id) ? scenesIn(d, id) : (c ? sectionsIn(d, c.story, id) : sectionsOf(d, id)).flatMap((s) => scenesIn(d, s.id));
}
export type PageRow = (Story | Chapter | Section | Scene | Sheet) & { tint?: number };
export const pageOf = (d: Data, id: string): PageRow | undefined => d.scenes.get(id) ?? d.sections.get(id) ?? d.chapters.get(id) ?? d.sheets.get(id) ?? d.stories.get(id);
/** What a page is in, from the closest to the story itself. */
export function around(d: Data, id: string): PageRow[] {
  const p = pageOf(d, id), up = !p || p.id === p.story ? undefined : 'section' in p ? p.section : (d.sections.has(id) && homeOf(d, p as Section)) || p.story, row = up && pageOf(d, up);
  return row ? [row, ...around(d, row.id)] : [];
}
/** Neither the page nor anything around it is deleted. */
export const isLive = (d: Data, id: string) => { const p = pageOf(d, id); return !!p && ![p, ...around(d, id)].some((x) => x.gone); };
/** The chapter that a page is, or is in. */
export const chapterOf = (d: Data, id: string) => [id, ...around(d, id).map((p) => p.id)].map((x) => d.chapters.get(x)).find(Boolean);
/** Chapters are numbered by their place, whatever their title. */
export const chapterNumber = (d: Data, c: Chapter) => c.before ? 'Before the story' : `Chapter ${chaptersOf(d, c.story).findIndex((x) => x.id === c.id) + 1}`;
export const optionsOf = (d: Data, scene: string) => list(d.options, (o) => o.scene === scene).sort(byOrd);
export const polesOf = (d: Data, story: string) => list(d.poles, (p) => p.story === story).sort((a, b) => a.at - b.at);
const letters = new Intl.Collator('en', { sensitivity: 'base', ignorePunctuation: true, numeric: true }); // the same order on every computer
/** The glossary and the bestiary go from A to Z, as a phone book does. */
export const byLetter = (kind: Sheet['kind']) => kind === 'term' || kind === 'monster';
/** The letter that a word is under in the glossary, without its accent: “Œuf” is under O. “#”: a number. Empty: it has no name yet. */
export function letterOf(title: string): string {
  const c = /[\p{L}\p{N}]/u.exec(title)?.[0] ?? ''; if (/\p{N}/u.test(c)) return '#';
  return /\p{Script=Latin}/u.test(c) ? [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].findLast((l) => letters.compare(l, c) <= 0)! : c.toUpperCase();
}
/** In the order that the team gave them, or from A to Z. */
export const sheetsOf = (d: Data, story: string, kind: Sheet['kind']) => list(d.sheets, (s) => s.story === story && s.kind === kind).sort((a, b) => (byLetter(kind) && letters.compare(a.title, b.title)) || byOrd(a, b));
export const partsOf = (d: Data, on: string) => list(d.parts, (p) => p.on === on).sort(byOrd);
/** All the words of a page, with those of its parts. `text` gives the words of one text. */
export const wordsOf = (d: Data, id: string, text: (id: string) => string) => [text(id), ...partsOf(d, id).map((p) => text(p.id).trim() && `${p.title}: ${text(p.id)}`)].map((s) => s.trim()).filter(Boolean).join('\n');
export const itemsOf = (d: Data, on: string) => list(d.items, (f) => f.on === on).sort(byOrd);
export const inspirationsOf = (d: Data, on: string) => list(d.inspirations, (x) => x.on === on).sort(byOrd);
export const pinsOf = (d: Data, on: string) => list(d.pins, (p) => p.on === on).sort(byOrd);
export const commentsOn = (d: Data, on: string) => list(d.comments, (c) => c.on === on && !c.why).sort((a, b) => a.at - b.at);
const NO_WHYS: Comment[] = [], inFields = new WeakMap<Data['comments'], Map<string, Comment[]>>();
/** The explanations of the words of one line. */
export function whysAt(d: Data, field: string): Comment[] {
  let m = inFields.get(d.comments);
  if (!m) { inFields.set(d.comments, m = new Map()); for (const c of list(d.comments, (x) => !!x.why && !!x.field).sort((a, b) => a.at - b.at)) m.set(c.field!, [...(m.get(c.field!) ?? []), c]); }
  return m.get(field) ?? NO_WHYS;
}
/** The explanatory side notes on the words of a page. */
export const whysOn = (d: Data, on: string) => list(d.comments, (c) => c.on === on && !!c.why).sort((a, b) => a.at - b.at);
export const conflictsOf = (d: Data, story: string) => list(d.conflicts, (c) => c.story === story);

/** The picture that stands for a page: the chosen one, else the first of its board. */
export function coverOf(d: Data, page: { id: string; cover?: string }): Pin | undefined {
  const pins = pinsOf(d, page.id).filter((p) => p.kind !== 'note');
  return pins.find((p) => p.id === page.cover) ?? pins.find((p) => p.kind === 'image') ?? pins[0];
}

/** Order number for a row dropped at `index` among `rows` (already without the moved row). Renumbers them if there is no room left. */
export function ordAt<R extends { id: string; ord: number }>(rows: R[], index: number, renumber: (id: string, ord: number) => void): number {
  const a = rows[index - 1]?.ord, b = rows[index]?.ord;
  if (a === undefined) return b === undefined ? 1 : b - 1;
  if (b === undefined) return a + 1;
  if (b - a > 1e-6) return (a + b) / 2;
  rows.forEach((r, i) => renumber(r.id, i < index ? i : i + 1));
  return index;
}

/** Classic ways to hold a story up. `at` is the usual place, from 0 (first scene) to 1 (last). */
export const STRUCTURES: { name: string; about: string; poles: [name: string, at: number, help: string][] }[] = [
  { name: 'Three acts', about: 'Seven tentpoles. The safe default for most games.', poles: [
    ['Hook', 0, 'Makes the player want to know more.'],
    ['Inciting incident', 0.12, 'Something breaks the normal world.'],
    ['First turn', 0.25, 'The hero commits. No way back.'],
    ['Midpoint', 0.5, 'What we believed turns out to be wrong.'],
    ['Low point', 0.75, 'Everything seems lost.'],
    ['Climax', 0.9, 'The final confrontation.'],
    ['Resolution', 1, 'The new normal, and what it cost.']] },
  { name: "Hero's journey", about: 'Twelve steps, for a quest.', poles: [
    ['Ordinary world', 0, 'Who the hero is before it all.'], ['Call to adventure', 0.08, 'The quest shows up.'], ['Refusal', 0.13, 'The hero hesitates.'],
    ['Mentor', 0.18, 'Someone gives advice or a tool.'], ['Crossing the threshold', 0.25, 'Into the unknown.'], ['Tests, allies, enemies', 0.37, 'Learning the rules.'],
    ['Approach', 0.45, 'Getting close to the danger.'], ['Ordeal', 0.5, 'Facing the greatest fear.'], ['Reward', 0.6, 'Something is won.'],
    ['The road back', 0.75, 'The consequences catch up.'], ['Resurrection', 0.9, 'The last and hardest test.'], ['Return', 1, 'Home, changed.']] },
  { name: 'Four parts', about: 'Kishōtenketsu: a twist instead of a conflict. Good for short or gentle games.', poles: [
    ['Introduction', 0, 'People and place.'], ['Development', 0.3, 'We get to know them.'], ['Twist', 0.65, 'Something from elsewhere changes the meaning.'], ['Conclusion', 1, 'Both sides come together.']] },
];

export interface Me { name: string; color: string }
/** A new story, ready to write in: tentpoles, one chapter, one section, one scene. */
export function createStory(doc: Y.Doc, title: string, ord: number, me: Me): { story: string; scene: string } {
  const story = newId(), stamp = { at: Date.now(), by: me.name };
  insert(doc, 'stories', { id: story, story, title, hook: '', ord, ...stamp });
  for (const [name, at, help] of STRUCTURES[0].poles) insert(doc, 'poles', { story, name, at, help });
  const chapter = insert(doc, 'chapters', { story, title: '', hook: '', ord: 1, ...stamp });
  const section = insert(doc, 'sections', { story, chapter, title: 'Opening', hook: '', ord: 1, tint: 0, ...stamp });
  return { story, scene: insert(doc, 'scenes', newScene(story, section, 1, me)) };
}
export const newScene = (story: string, section: string, ord: number, me: Me): Omit<Scene, 'id'> =>
  ({ story, section, ord, title: '', hook: '', kind: 'scene', need: 'must', cut: 'keep', heat: 3, tags: [], onlyIf: [], at: Date.now(), by: me.name });
