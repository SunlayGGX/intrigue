// What the player goes through: which scenes play for a set of choices, and how the story lays out as a map.
import { chapterNumber, chaptersOf, optionsOf, polesOf, scenesIn, scenesOf, sectionsIn, sectionsOf, type Data, type Option, type Pole, type Scene, type Section } from './model.ts';

/** Does this scene, or passage, play for these picks? Any option of the same choice will do; every choice involved must agree. */
export function plays(d: Data, onlyIf: string[], picks: ReadonlySet<string>): boolean {
  const byChoice = new Map<string, boolean>();
  for (const id of onlyIf) {
    const o = d.options.get(id);
    if (o && !o.gone && !d.scenes.get(o.scene)?.gone) byChoice.set(o.scene, (byChoice.get(o.scene) ?? false) || picks.has(id));
  }
  return [...byChoice.values()].every(Boolean);
}

/** The scenes one player sees, in order. Stops at the first ending reached. */
export function pathFor(d: Data, story: string, picks: ReadonlySet<string>, withOptional = true): Scene[] {
  const out: Scene[] = [];
  for (const s of scenesOf(d, story)) {
    if (s.cut === 'cut' || s.kind === 'gap' || (!withOptional && s.need === 'optional') || !plays(d, s.onlyIf, picks)) continue;
    out.push(s);
    if (s.kind === 'ending') break;
  }
  return out;
}

export interface Spot { scene: Scene; col: number; lane: number; side: boolean }
export interface Lane { section: Section; spots: Spot[]; cols: number; lanes: number }
/** thread: the way of the player. side: an optional or cut scene. echo: a choice felt later on. */
export interface Edge { from: string; to: string; kind: 'thread' | 'side' | 'echo'; /** The answer this way starts from. */ option?: string }

/**
 * One row per section, scenes from left to right. Scenes behind different answers of the same choice sit on
 * parallel lanes; optional and cut scenes hang under the scene before them.
 * `felt`: options that a passage inside a scene depends on, as [option, scene].
 */
export function layout(d: Data, story: string, felt: [string, string][] = []): { rows: Lane[]; edges: Edge[] } {
  interface End { id: string; option?: string }
  const edges: Edge[] = [], rows: Lane[] = [], join = (from: End, to: string) => edges.push({ from: from.id, to, kind: 'thread', option: from.option });
  const live = (s: Scene) => s.onlyIf.map((id) => d.options.get(id)).filter((o): o is Option => !!o && !o.gone && !d.scenes.get(o.scene)?.gone);
  let ends: End[] = [];
  for (const section of sectionsOf(d, story)) {
    const spots: Spot[] = [], depth: number[] = [], scenes = scenesIn(d, section.id);
    let col = -1, last = '';
    const put = (scene: Scene, c: number, lane: number, side: boolean) => { spots.push({ scene, col: c, lane, side }); depth[c] = Math.max(depth[c] ?? 0, lane + 1); };
    for (let i = 0; i < scenes.length; i++) {
      const s = scenes[i];
      if (s.need === 'optional' || s.cut === 'cut') {
        col = Math.max(col, 0); put(s, col, depth[col] ?? 0, true);
        const from = last || ends[0]?.id; if (from) edges.push({ from, to: s.id, kind: 'side' });
        continue;
      }
      const choice = live(s)[0]?.scene;
      if (!choice) {
        for (const e of ends) join(e, s.id);
        put(s, ++col, 0, false); last = s.id; ends = s.kind === 'ending' ? [] : [{ id: s.id }];
        continue;
      }
      // Every main scene that follows and depends on the same choice belongs to the same fork.
      const branches = new Map<string, Scene[]>(), side: [Scene, Scene][] = [];
      let before = s;
      for (; i < scenes.length; i++) {
        const x = scenes[i];
        if (x.need === 'optional' || x.cut === 'cut') { side.push([x, before]); continue; }
        if (live(x)[0]?.scene !== choice) break;
        const key = [...x.onlyIf].sort().join(); branches.set(key, [...(branches.get(key) ?? []), x]); before = x;
      }
      i--;
      const start = col + 1, next: End[] = [], used = new Set<string>();
      let lane = 0;
      for (const branch of branches.values()) {
        const via = live(branch[0]).filter((o) => o.scene === choice); via.forEach((o) => used.add(o.id));
        for (const e of ends) if (e.id === choice) via.forEach((o) => join({ id: choice, option: o.id }, branch[0].id)); else join(e, branch[0].id);
        branch.forEach((x, k) => { put(x, start + k, lane, false); if (k) join({ id: branch[k - 1].id }, x.id); });
        const tail = branch.at(-1)!; if (tail.kind !== 'ending') next.push({ id: tail.id });
        lane++; col = Math.max(col, start + branch.length - 1);
      }
      for (const [x, by] of side) { const c = spots.find((p) => p.scene === by)!.col; put(x, c, depth[c], true); edges.push({ from: by.id, to: x.id, kind: 'side' }); }
      // Answers without a scene of their own go straight on.
      const rest = optionsOf(d, choice).filter((o) => !used.has(o.id));
      if (rest.length) next.push(...ends.flatMap((e) => (e.id === choice ? rest.map((o) => ({ id: choice, option: o.id })) : [e])));
      ends = next; last = before.id;
    }
    rows.push({ section, spots, cols: Math.max(1, col + 1), lanes: Math.max(1, ...depth.map((n) => n ?? 0)) });
  }
  const linked = new Set(edges.map((e) => `${e.from} ${e.to}`)), shown = new Set(rows.flatMap((r) => r.spots.map((p) => p.scene.id)));
  const echo = (o: Option | undefined, to: string) => {
    if (!o || o.gone || o.scene === to || !shown.has(o.scene) || !shown.has(to) || linked.has(`${o.scene} ${to}`)) return;
    linked.add(`${o.scene} ${to}`); edges.push({ from: o.scene, to, kind: 'echo', option: o.id });
  };
  for (const r of rows) for (const p of r.spots) for (const o of live(p.scene)) echo(o, p.scene.id);
  for (const [o, to] of felt) echo(d.options.get(o), to);
  return { rows, edges };
}

export interface Held { pole: Pole; scene?: Scene; /** Place in the story, 0 to 1. */ at?: number; /** Comes before the tentpole that should precede it. */ early?: boolean }
export interface Structure { scenes: Scene[]; held: Held[]; gaps: { text: string; scene?: string; pole?: string }[] }
/** How well the tentpoles hold the story, and where it sags. */
export function structure(d: Data, story: string): Structure {
  const scenes = scenesOf(d, story).filter((s) => s.cut !== 'cut'), gaps: Structure['gaps'] = [], last = Math.max(1, scenes.length - 1);
  let reached = -1;
  const held = polesOf(d, story).map((pole): Held => {
    const i = scenes.findIndex((s) => s.pole === pole.id);
    if (i < 0) { gaps.push({ text: `No scene holds up “${pole.name}” yet`, pole: pole.id }); return { pole }; }
    const early = i < reached; reached = Math.max(reached, i);
    if (early) gaps.push({ text: `“${pole.name}” comes too early: an earlier tentpole plays after it`, scene: scenes[i].id });
    return { pole, scene: scenes[i], at: i / last, early };
  });
  for (const s of scenes) if (s.kind === 'gap') gaps.push({ text: s.title || 'Something is missing here', scene: s.id });
  const up = held.filter((h) => h.scene && !h.early);
  for (let k = 1; k < up.length; k++) {
    const a = scenes.indexOf(up[k - 1].scene!), b = scenes.indexOf(up[k].scene!), between = scenes.slice(a + 1, b);
    // A long flat stretch: at least five scenes in a row that never change tension.
    if (between.length >= 5 && new Set(between.map((s) => s.heat)).size === 1) gaps.push({ text: `${between.length} scenes at the same tension between “${up[k - 1].pole.name}” and “${up[k].pole.name}”`, scene: between[0].id });
  }
  for (const c of chaptersOf(d, story)) if (!sectionsIn(d, story, c.id).length) gaps.push({ text: `“${c.title || chapterNumber(d, c)}” has no section` });
  for (const s of sectionsOf(d, story)) if (!scenesIn(d, s.id).some((x) => x.cut !== 'cut')) gaps.push({ text: `“${s.title || 'Untitled section'}” has no scene` });
  return { scenes, held, gaps };
}
