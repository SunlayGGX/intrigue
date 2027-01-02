// The window's side of the shared document: reading it from React, changing it with undo, and who else is here.
import { useEffect, useSyncExternalStore } from 'react';
import { ySyncPluginKey } from '@tiptap/y-tiptap';
import { Awareness, applyAwarenessUpdate, encodeAwarenessUpdate, removeAwarenessStates } from 'y-protocols/awareness';
import * as Y from 'yjs';
import type { Bridge, Net, Prefs, Release } from '../core/bridge.ts';
import { readBody, settle, type Json } from '../core/merge.ts';
import { moveFor, placesOf } from '../core/cast.ts';
import * as M from '../core/model.ts';
import { schema } from '../core/schema.ts';
import { readLink } from '../core/links.ts';
import { called } from '../core/names.ts';
import { countWords, minutes, optionsIn, plainText, speakers } from '../core/text.ts';

export const bridge = (window as unknown as { bridge: Bridge }).bridge;
export const doc = new Y.Doc(), aware = new Awareness(doc);

/** A value that React components can watch. */
export class Cell<T> {
  value: T; private subs = new Set<() => void>();
  constructor(v: T) { this.value = v; }
  set(v: T) { this.value = v; this.subs.forEach((f) => f()); }
  watch = (f: () => void) => { this.subs.add(f); return () => void this.subs.delete(f); };
}
export const useCell = <T,>(c: Cell<T>): T => useSyncExternalStore(c.watch, () => c.value);

/** How many dark screens are open. On them, the buttons of the window are light in both themes. */
export const night = new Cell(0);
export const useNight = (on: boolean) => useEffect(() => { if (!on) return; night.set(night.value + 1); return () => night.set(night.value - 1); }, [on]);

export type View = 'map' | 'rhythm' | 'page';
export type Tab = 'about' | 'notes' | 'comments' | 'chat';
export type Panel = '' | 'settings' | 'search' | 'conflicts' | 'trash' | 'poles' | 'read' | 'board';
export interface Ui { story: string; /** The page looked at, or picked on the map: a story, a chapter, a section or a scene. */ page: string; view: View; tab: Tab; side: boolean; outline: boolean; panel: Panel; /** Characters, locations and notes are open beside the reader, and the one that is read there. */ beside: boolean; sheet: string; /** Where somebody was before the page of a character, a location, a word or a side note. */ from?: Pick<Ui, 'page' | 'view'>; /** A comment or pin to bring into view. */ focus: string }
export const ui = new Cell<Ui>({ story: '', page: '', view: 'map', tab: 'about', side: true, outline: true, panel: '', beside: false, sheet: '', focus: '' });
export const useUi = () => useCell(ui);
export const go = (p: Partial<Ui>) => { if (about.second && p.page) return bridge.other({ go: p }); const was = ui.value, v = { ...was, ...p }, { sheets } = now(); if (p.page && p.page !== was.page && !('focus' in p)) v.focus = ''; if (v.story !== was.story) v.from = undefined; else if (sheets.has(v.page) && !sheets.has(was.page)) v.from = { page: was.page, view: was.view }; ui.set(v); if (!about.second && ('page' in p || 'story' in p || 'view' in p || 'side' in p || 'outline' in p)) setPrefs({ story: v.story, page: v.page, view: v.view, side: v.side, outline: v.outline }); };

export const prefs = new Cell<Prefs>({ name: '', color: '#2f6f9f', theme: 'system', seen: {} });
/** Shows a sheet to read it: in the second window if this person has one, else beside the reader. */
export const openSheet = (id: string) => (prefs.value.second && !about.second ? bridge.other({ show: { story: ui.value.story, sheet: id } }) : go({ beside: true, sheet: id, ...(ui.value.tab === 'chat' ? { tab: 'about' as const } : {}) }));
export const setPrefs = (p: Partial<Prefs>) => { prefs.set({ ...prefs.value, ...p }); bridge.prefs(p); if (p.name || p.color) iAm(); };
export const me = (): M.Me => ({ name: prefs.value.name || 'Someone', color: prefs.value.color });
export const net = new Cell<Net>({ role: 'client', state: 'none', problem: '', files: 0, savedAt: 0, unsaved: false, ai: { check: '', explain: '' } });
/** `second`: this is the second window, which only shows a character, a location, a word or a side note. */
export const about = { version: '', updated: '', failed: '', second: false };
/** An update that was downloaded by itself. */
export const release = new Cell<Release | null>(null);

// ---- Data. Rows are read once and kept until they change; texts are read when somebody asks. ----
const data = new Cell<M.Data>(M.emptyData());
export const now = () => data.value;
export const useData = () => useCell(data);
export interface Digest { json: Json; text: string; words: number; options: string[]; /** Who speaks in it. */ who: string[]; pictures: { file: string; kind: string; text: string }[] }
const digests = new Map<string, Digest>(), texts = new Cell(0);
const NONE: Digest = { json: { type: 'doc' }, text: '', words: 0, options: [], who: [], pictures: [] };
export const tableOf = (id: string): M.Table | null => M.TEXTS.find((t) => M.table(doc, t).has(id)) ?? null;
export const bodyFor = (id: string) => { const t = tableOf(id); return t ? M.bodyOf(doc, t, id) : undefined; };
export function digest(id: string): Digest {
  let d = digests.get(id);
  if (!d) {
    const f = bodyFor(id); if (!f) return NONE;
    const json = readBody(f), text = plainText(json);
    const pictures = (json.content ?? []).filter((n) => n.type === 'picture').map((n) => n.attrs as unknown as Digest['pictures'][number]);
    digests.set(id, d = { json, text, words: countWords(text), options: optionsIn(json), who: speakers(json), pictures });
  }
  return d;
}
/** Renders again when any text changes. */
export const useTexts = () => useCell(texts);
export const minutesFor = (d: M.Data, s: { id: string; hook: string }) => minutes([s, ...M.partsOf(d, s.id)].reduce((n, x) => n + digest(x.id).words, countWords(s.hook)), M.pinsOf(d, s.id).length);
let textsSoon = 0;
for (const t of M.TABLES) M.table(doc, t).observeDeep((events) => {
  const rows = new Set<string>(); let words = false;
  for (const e of events) {
    if (!e.path.length) for (const id of e.changes.keys.keys()) { rows.add(id); digests.delete(id); words = true; }
    else if (e.path.length === 1) { rows.add(String(e.path[0])); if (e.changes.keys.has('body')) digests.delete(String(e.path[0])); }
    else { digests.delete(String(e.path[0])); words = true; }
  }
  if (words && !textsSoon) textsSoon = window.setTimeout(() => { textsSoon = 0; texts.set(texts.value + 1); }, 150);
  if (!rows.size) return;
  const next = new Map(data.value[t] as Map<string, unknown>), all = M.table(doc, t);
  for (const id of rows) { const m = all.get(id); if (m) next.set(id, M.plain(id, m)); else next.delete(id); }
  data.set({ ...data.value, [t]: next });
});

// ---- Changes and undo. One history for everything: words, order, pictures, answers. ----
const LOCAL = 'local';
export const undo = new Y.UndoManager(M.TABLES.map((t) => M.table(doc, t)), { trackedOrigins: new Set([LOCAL, ySyncPluginKey]), captureTimeout: 600 });
undo.destroy = () => {}; // an editor that closes would end the history of the whole window
export const history = new Cell({ undo: false, redo: false });
// A message with “Undo” goes away at the next change: its button would take back that one instead.
const told = () => { history.set({ undo: undo.undoStack.length > 0, redo: undo.redoStack.length > 0 }); if (toasts.value.some((t) => t.undo)) toasts.set(toasts.value.filter((t) => !t.undo)); };
undo.on('stack-item-added', (e) => { if (!e.stackItem.meta.has('page')) e.stackItem.meta.set('page', ui.value.page); told(); });
undo.on('stack-item-popped', (e) => { told(); const page = e.stackItem.meta.get('page') as string | undefined, r = page && rowOf(now(), page); if (r && M.isLive(now(), r.id) && page !== ui.value.page) go({ page, story: r.story }); });
undo.on('stack-cleared', told);
/** One change, one step back. */
export function act<T>(f: () => T): T { undo.stopCapturing(); const r = doc.transact(f, LOCAL); undo.stopCapturing(); return r; }
/** Typing in a field: letters typed in one go are undone in one go. */
export const typing = (f: () => void) => doc.transact(f, LOCAL);
export const stamp = () => ({ at: Date.now(), by: me().name });

export const rowOf = M.pageOf;
export const kindOfPage = (d: M.Data, id: string) => d.sheets.get(id)?.kind ?? (d.scenes.has(id) ? 'scene' : d.sections.has(id) ? 'section' : d.chapters.has(id) ? (d.chapters.get(id)!.before ? 'context' : 'chapter') : 'story');
export function edit(id: string, p: Partial<M.Scene & M.Section & Pick<M.Sheet, 'aka' | 'titles' | 'quote' | 'rank'>>, typed = false) {
  const t = tableOf(id); if (t) (typed ? typing : act)(() => M.patch(doc, t, id, { ...p, ...stamp() } as never));
}
/** The text of a page changed: say when and by whom, outside of the history. */
export const touched = (id: string) => { const t = tableOf(id); if (t) doc.transact(() => M.patch(doc, t, id, stamp() as never), 'stamp'); };

export function addScene(section: string, index: number, more: Partial<M.Scene> = {}): string {
  const d = now(), s = d.sections.get(section)!, rows = M.scenesIn(d, section), all = M.sectionsOf(d, s.story);
  const last = rows[index - 1] ?? all.slice(0, all.findIndex((x) => x.id === section)).flatMap((x) => M.scenesIn(d, x.id)).at(-1); // it goes on at the tension and in the location of the scene before it
  return act(() => M.insert(doc, 'scenes', { ...M.newScene(s.story, section, ordFor('scenes', rows, index), me()), ...(last && { heat: last.heat, ...Object.fromEntries(placesOf(d, last.id).map((x) => [M.linkTo(x.id), 'in'])) }), ...more }));
}
/** A new section at the end of a chapter: the one looked at, else the last one. */
export function addSection(story: string, chapter = [M.chapterOf(now(), ui.value.page), M.chaptersOf(now(), story).at(-1)].find((c) => c && !c.before)?.id): string {
  const rows = M.sectionsIn(now(), story, chapter);
  return act(() => M.insert(doc, 'sections', { story, chapter, title: '', hook: '', ord: ordFor('sections', rows, rows.length), tint: M.sectionsOf(now(), story).length % 8, ...stamp() }));
}
/** A new chapter at the end. The first one of a story takes all its sections. With `from`, it starts at that section and takes the ones that follow it. */
export function addChapter(story: string, from?: string): string {
  const all = M.chaptersOf(now(), story), was = from ? M.chapterOf(now(), from) : undefined, home = M.sectionsIn(now(), story, was?.id), taken = from ? home.slice(home.findIndex((s) => s.id === from)) : all.length ? [] : home;
  return act(() => {
    const id = M.insert(doc, 'chapters', { story, title: '', hook: '', ord: ordFor('chapters', all, !from ? all.length : was ? all.indexOf(was) + 1 : 0), ...stamp() });
    for (const s of taken) M.patch(doc, 'sections', s.id, { chapter: id });
    return id;
  });
}
/** The page about what happened before the story. */
export const addContext = (story: string) => act(() => M.insert(doc, 'chapters', { story, before: true, title: '', hook: '', ord: 0, ...stamp() }));
/** A new character, location, monster, word of the glossary or side note, at the end of its list. */
export function addSheet(kind: M.Sheet['kind'], title = ''): string {
  const { story } = ui.value, all = M.sheetsOf(now(), story, kind);
  return act(() => {
    const on = M.insert(doc, 'sheets', { story, kind, title, hook: '', ord: (all.at(-1)?.ord ?? 0) + 1, tint: all.length % 8, ...stamp() });
    if (kind === 'monster') ['Description', 'Lore'].forEach((t, i) => M.insert(doc, 'parts', { story, on, title: t, ord: i + 1, ...stamp() }));
    return on;
  });
}
/** A new subject on the page of a character. `ord`: the usual subjects have the same place on every page. */
export const addPart = (on: string, title: string, ord: number) => act(() => M.insert(doc, 'parts', { story: rowOf(now(), on)!.story, on, title, ord, ...stamp() }));
/** Says who is on a page, or where it takes place. */
export const link = (page: string, sheet: string, to: M.Move) => edit(page, { [M.linkTo(sheet)]: moveFor(now(), page, sheet, to) });
/** The same, by any of its names: the sheet is made if there is none yet. */
export const linkName = (page: string, kind: M.Sheet['kind'], name: string) => act(() => link(page, called(now(), ui.value.story, kind, name) ?? addSheet(kind, name.trim()), 'in'));
/** Closes chapters and sections of the outline, or opens sheets in place. Only for this person. */
export const fold = (ids: string[], on: boolean) => setPrefs({ folded: [...(prefs.value.folded ?? []).filter((x) => !ids.includes(x)), ...(on ? ids : [])] });

const ordFor = (t: M.Table, rows: { id: string; ord: number }[], index: number) => M.ordAt(rows, index, (id, ord) => M.patch(doc, t, id, { ord } as never));
/** Puts a row at `index` among `all`, the rows of the place it goes to. */
function move(t: M.Table, id: string, all: { id: string; ord: number }[], index: number, to: object = {}) {
  const was = all.findIndex((r) => r.id === id), rows = all.filter((r) => r.id !== id), at = was >= 0 && was < index ? index - 1 : index;
  if (was !== at) act(() => M.patch(doc, t, id, { ...to, ord: ordFor(t, rows, at) } as never));
}
export const moveScene = (id: string, section: string, index: number) => move('scenes', id, M.scenesIn(now(), section), index, { section });
export const moveSection = (id: string, chapter: string | undefined, index: number) => move('sections', id, M.sectionsIn(now(), now().sections.get(id)!.story, chapter), index, { chapter });
export const moveSheet = (id: string, index: number) => { const s = now().sheets.get(id)!; move('sheets', id, M.sheetsOf(now(), s.story, s.kind), index); };
export const moveChapter = (id: string, index: number) => move('chapters', id, M.chaptersOf(now(), now().chapters.get(id)!.story), index);

export function remove(t: M.Table, id: string) { act(() => M.patch(doc, t, id, { gone: Date.now() } as never)); stepOut(id); }
/** Deletes an explanation, with those of its own words. */
export const removeWhy = (id: string) => act(() => { const drop = (x: string) => { for (const c of M.whysAt(now(), `${x}.text`)) drop(c.id); M.patch(doc, 'comments', x, { gone: Date.now() }); }; drop(id); });
/** The page looked at went away with `id`: look at what that was in. */
const stepOut = (id: string) => { const { page } = ui.value; if (page && !M.isLive(now(), page)) go({ page: M.around(now(), id).find((p) => M.isLive(now(), p.id))?.id ?? '' }); };
/** Deletes a page with everything in it. The message has a way back. */
export function erase(id: string) {
  const kind = kindOfPage(now(), id), title = rowOf(now(), id)!.title;
  remove(tableOf(id)!, id);
  if (kind === 'story') go({ story: M.storiesOf(now())[0]?.id ?? '', page: '' });
  toast(`${title ? `“${title}”` : `The ${kind}`} was deleted.`, false, true);
}
/** Deletes only the chapter. Its sections keep their place in the story: at the end of the chapter before it, or outside of any chapter. */
export function ungroup(id: string) {
  const c = now().chapters.get(id)!, all = M.chaptersOf(now(), c.story), to = all[all.indexOf(c) - 1]?.id, last = M.sectionsIn(now(), c.story, to).at(-1)?.ord ?? 0;
  const own = M.sectionsIn(now(), c.story, id), links = Object.entries(c).filter(([k]) => k[0] === '@') as [`@${string}`, M.Move][];
  act(() => {
    own.forEach((s, i) => M.patch(doc, 'sections', s.id, { chapter: to, ord: last + 1 + i })); M.patch(doc, 'chapters', id, { gone: Date.now() });
    // Who came with the chapter comes with its first section, and leaves with its last one.
    for (const [k, v] of links) { const a = own[0], z = own.at(-1); if (a && !a[k]) M.patch(doc, 'sections', a.id, { [k]: v === 'last' && a !== z ? 'in' : v }); if (z && v === 'last' && a !== z && !z[k]) M.patch(doc, 'sections', z.id, { [k]: v }); }
  });
  stepOut(id); toast('The chapter was deleted, its sections stay.', false, true);
}
/** Brings back a deleted page, and what it was in. */
export const restore = (id: string) => act(() => { for (const p of [{ id }, ...M.around(now(), id)]) M.patch(doc, tableOf(p.id)!, p.id, { gone: undefined }); });
export const decide = (c: M.Conflict, side: 'mine' | 'theirs') => act(() => settle(schema, doc, c, side));

/** The hole and the answers that lead to a scene are edited here, so that the last one removed frees it. */
export function setOnlyIf(scene: string, option: string, on: boolean) {
  const s = now().scenes.get(scene); if (!s) return;
  edit(scene, { onlyIf: on ? [...new Set([...s.onlyIf, option])] : s.onlyIf.filter((x) => x !== option) });
}

export async function addFiles(on: string, files: Iterable<File>, at?: { x: number; y: number }): Promise<M.Pin[]> {
  const out: M.Pin[] = [], story = rowOf(now(), on)?.story; if (!story) return out;
  for (const f of files) {
    try {
      const { file, kind } = await bridge.addFile(f), size = await measure(file, kind), last = M.pinsOf(now(), on).at(-1)?.ord ?? 0;
      const pin = { story, on, kind, file, ...size, text: '', job: 'all' as const, ord: last + 1, by: me().name, at: Date.now(), ...(at ? { x: at.x + out.length * 30, y: at.y + out.length * 30 } : {}) };
      out.push({ ...pin, id: act(() => { const id = M.insert(doc, 'pins', pin); M.patch(doc, tableOf(on)!, on, stamp() as never); return id; }) });
    } catch (e) { toast((e as Error).message, true); }
  }
  return out;
}
/** Keeps a file and measures it, for a picture inside a text. */
/** Puts every link of a text on a page. */
export function addLinks(on: string, text: string): boolean {
  const all = text.split(/\s+/).flatMap((t) => readLink(t) ?? []), story = rowOf(now(), on)?.story; if (!story) return false; if (!all.length) { toast('This is not a link. Copy the address of the page, as in https://example.com.', true); return false; }
  const last = M.inspirationsOf(now(), on).at(-1)?.ord ?? 0, ids = act(() => { M.patch(doc, tableOf(on)!, on, stamp() as never); return all.map(({ url, from, to }, i) => M.insert(doc, 'inspirations', { story, on, url, label: '', ord: last + 1 + i, from, to, ...stamp() })); });
  all.forEach((x, i) => { if (x.video) void lookAt(ids[i], x.video); }); return true;
}
/** The title and the picture of a video, from YouTube. They belong to adding it, so they are no step of their own to undo. */
export async function lookAt(id: string, video: string) {
  const v = await bridge.video(video).catch(() => null), x = now().inspirations.get(id); // offline: the link works without them
  if (v && x && !x.gone) doc.transact(() => M.patch(doc, 'inspirations', id, { ...(!x.label && v.title && { label: v.title }), ...(v.file && { file: v.file }) }), 'stamp');
}
export const editLink = (x: M.Inspiration, c: Partial<M.Inspiration>, typed: boolean) => (typed ? typing : act)(() => { M.patch(doc, 'inspirations', x.id, c); M.patch(doc, tableOf(x.on)!, x.on, stamp() as never); });
export async function keepFile(f: File) { const { file, kind } = await bridge.addFile(f); return { file, kind, ...(await measure(file, kind)) }; }
const measure = (file: string, kind: string) => new Promise<{ w: number; h: number }>((ok, fail) => {
  const src = `app://media/${file}`, bad = () => fail(new Error('This file cannot be shown. Save it as PNG, JPEG or MP4 and try again.'));
  if (kind === 'video') { const v = document.createElement('video'); v.preload = 'metadata'; v.onloadedmetadata = () => (v.videoWidth ? ok({ w: v.videoWidth, h: v.videoHeight }) : bad()); v.onerror = bad; v.src = src; }
  else { const i = new Image(); i.onload = () => ok({ w: i.naturalWidth, h: i.naturalHeight }); i.onerror = bad; i.src = src; }
});
export const pickFiles = () => new Promise<File[]>((ok) => { const i = document.createElement('input'); i.type = 'file'; i.multiple = true; i.accept = 'image/png,image/jpeg,image/webp,image/gif,image/avif,image/bmp,video/mp4,video/webm,video/quicktime'; i.onchange = () => ok([...(i.files ?? [])]); i.oncancel = () => ok([]); i.click(); });

// ---- What this person has not read yet ----
export type News = '' | 'new' | 'changed';
export const newsOf = (p: Prefs, row: { id: string; at?: number; by?: string }): News => (!row.at || row.by === p.name || row.at <= (p.seen[row.id] ?? 0) ? '' : p.seen[row.id] ? 'changed' : 'new');
export const markSeen = (...ids: string[]) => { const p = prefs.value, fresh = ids.filter((id) => { const r = rowOf(now(), id); return r?.at && r.at > (p.seen[id] ?? 0); }); if (fresh.length) setPrefs({ seen: { ...p.seen, ...Object.fromEntries(fresh.map((id) => [id, Date.now()])) } }); };

// ---- Messages at the bottom of the window ----
export const toasts = new Cell<{ id: number; text: string; bad?: boolean; undo?: boolean }[]>([]);
export function toast(text: string, bad = false, undoable = false) { const id = Math.random(); toasts.set([...toasts.value.slice(-2), { id, text, bad, undo: undoable }]); setTimeout(() => toasts.set(toasts.value.filter((t) => t.id !== id)), bad ? 9000 : 5000); }

/** Is there a model to ask? If not, says what to do about it. */
export function hasModel(): boolean { if (net.value.ai.explain) return true; toast(net.value.role === 'server' ? 'No model to ask yet. Download one in Settings, under “Writing assistant”.' : net.value.state === 'online' ? 'The server has no model to ask yet. Its owner can download one in its settings.' : 'The model is on the server, and the server is not connected.', true); return false; }
export const saveNow = () => bridge.saveNow().then((where) => toast(net.value.role === 'server' ? 'Saved.' : where === 'server' ? 'The server saved your work.' : net.value.link?.joined ? 'Saved on this computer. The server gets it as soon as it is connected.' : 'Saved on this computer.'), (e: Error) => toast(e.message, true));

// ---- The other computers ----
/** Files that just arrived, for pictures that were waiting. */
export const arrived = new EventTarget();
export interface Person { id: number; name: string; color: string; page: string }
export const people = new Cell<Person[]>([]);
const iAm = () => { const { name, color } = me(); aware.setLocalStateField('user', { name, color }); };
aware.on('change', () => people.set([...aware.getStates()].filter(([id, s]) => id !== doc.clientID && s.user).map(([id, s]) => ({ id, name: String(s.user.name), color: String(s.user.color), page: String(s.page ?? '') }))));
aware.on('update', ({ added, updated, removed }: Record<string, number[]>, origin: unknown) => { if (origin === 'local' && !about.second) bridge.aware(encodeAwarenessUpdate(aware, [...added, ...updated, ...removed])); });
ui.watch(() => { if (aware.getLocalState()?.page !== ui.value.page) aware.setLocalStateField('page', ui.value.page); });
doc.on('update', (u: Uint8Array, origin: unknown) => { if (origin !== 'remote') bridge.update(u); });

export async function start(on: Pick<Parameters<Bridge['on']>[0], 'word' | 'other'>) {
  bridge.on({
    ...on,
    update: (u) => Y.applyUpdate(doc, new Uint8Array(u), 'remote'),
    aware: (u) => applyAwarenessUpdate(aware, new Uint8Array(u), 'remote'),
    file: (f) => arrived.dispatchEvent(new CustomEvent('file', { detail: f })),
    prefs: (p) => prefs.set({ ...prefs.value, ...p }),
    release: (r) => { release.set(r); if (r && !r.closing && !about.second) toast(`Intrigue ${r.version} is ready. It installs when you close ${net.value.role === 'server' ? 'this window' : 'the app'}.`); },
    conflicts: (n) => { if (about.second) return; toast(`${n === 1 ? 'One thing was' : `${n} things were`} changed both here and by the team while you were apart.`); go({ panel: 'conflicts' }); },
    net: (n) => {
      const was = net.value.state; net.set(n);
      if (n.role === 'client' && was === 'online' && n.state !== 'online') removeAwarenessStates(aware, [...aware.getStates().keys()].filter((i) => i !== doc.clientID), 'offline');
      if (was !== 'online' && n.state === 'online' && !about.second) bridge.aware(encodeAwarenessUpdate(aware, [doc.clientID]));
    },
  });
  const s = await bridge.load();
  about.version = s.version; about.updated = s.updated; about.failed = s.failed; about.second = !!s.second; release.set(s.release); net.set(s.net); prefs.set(s.prefs);
  Y.applyUpdate(doc, new Uint8Array(s.doc), 'remote'); if (s.aware) applyAwarenessUpdate(aware, new Uint8Array(s.aware), 'remote');
  if (s.second) return ui.set({ ...ui.value, ...s.second, beside: true });
  iAm();
  const stories = M.storiesOf(now()), story = stories.find((x) => x.id === s.prefs.story) ?? stories[0], page = story && s.prefs.page ? rowOf(now(), s.prefs.page) : undefined;
  ui.set({ ...ui.value, story: story?.id ?? '', page: page && M.isLive(now(), page.id) && page.story === story?.id ? page.id : '', view: s.prefs.view ?? 'map', side: s.prefs.side ?? true, outline: s.prefs.outline ?? true });
  aware.setLocalStateField('page', ui.value.page);
}
