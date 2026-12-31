// The story as a map. Chapters are headings, sections are rows of paper, scenes are cards, and the red thread is the way of the player.
// Places are worked out from the order of the scenes: dragging a card changes the story, never only the drawing.
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { BaseEdge, Handle, MiniMap, Position, ReactFlow, ReactFlowProvider, useReactFlow, useViewportStore, type Connection, type Edge as FlowEdge, type EdgeProps, type Node, type NodeProps } from '@xyflow/react';
import '@xyflow/react/dist/base.css';
import { CircleDashed, Flag, GraduationCap, MessageSquare, Maximize, Plus, Scissors, Split, Tent, ZoomIn, ZoomOut } from 'lucide-react';
import { layout, type Edge as Way } from '../core/flow.ts';
import { isThere } from '../core/cast.ts';
import { itemsOf, chapterNumber, chaptersOf, commentsOn, contextOf, coverOf, optionsOf, scenesIn, sectionsIn, type Chapter, type Data, type Scene, type Section } from '../core/model.ts';
import { many, minutesLabel } from '../core/text.ts';
import { IconButton, Pic, cx } from './bits.tsx';
import { OnCard } from './Cast.tsx';
import { titleOf } from './Outline.tsx';
import { holds, menuFor } from './PageMenu.tsx';
import { whenLabel } from './Prose.tsx';
import { addChapter, addScene, addSection, digest, go, minutesFor, moveScene, newsOf, people, prefs, setOnlyIf, useCell, useData, useTexts, useUi } from './store.ts';

const W = 236, GAP = 64, LANE = 26, HEAD = 92, PAD = 28, ROWS = 64, CHAPTER = 78, BEFORE = 148, COVER = 112, TEXT = 90, ADD = 44, OPTION = 30, THREAD = 52;
const tall = (d: Data, s: Scene) => { const n = optionsOf(d, s.id).length; return (s.kind === 'gap' ? 122 : COVER + TEXT) + (n ? n * OPTION + 10 : 0); };

type SceneNode = Node<{ scene: Scene; tint: number; h: number }, 'scene'>;
type BandNode = Node<{ section: Section; w: number; h: number; minutes: number; count: number }, 'band'>;
type ChapterNode = Node<{ chapter: Chapter; name: string; w: number; minutes: number; holds: string; empty: boolean }, 'chapter'>;
type BeforeNode = Node<{ page: Chapter; minutes: number }, 'before'>;
type AddNode = Node<{ section: string; n: number }, 'add'>;
type MarkNode = Node<Record<string, never>, 'mark'>;

const Card = memo(function Card({ data: { scene: s, tint, h }, selected }: NodeProps<SceneNode>) {
  const d = useData(), p = useCell(prefs), here = useCell(people).filter((x) => x.page === s.id), cover = coverOf(d, s), picture = cover?.file ? { file: cover.file, kind: cover.kind } : digest(s.id).pictures[0], options = optionsOf(d, s.id), pole = s.pole ? d.poles.get(s.pole) : undefined, learns = itemsOf(d, s.id).filter((x) => x.label), talk = commentsOn(d, s.id).filter((c) => !c.done && !c.re).length, news = newsOf(p, s), star = d.sheets.get(useUi().page);
  useTexts();
  return <div className={cx('card', s.kind, s.need, s.cut, selected && 'selected', !picture && 'bare', star && star.kind !== 'note' && !isThere(d, star.id, s.id) && 'away')} data-tint={tint} style={{ width: W, height: h }}>
    <Handle type="target" position={Position.Left} style={{ top: THREAD }} isConnectableStart={false} />
    <Handle type="source" position={Position.Right} style={{ top: THREAD }} isConnectable={false} />
    {s.kind !== 'gap' && <div className="cover">{picture ? <Pic thumb file={picture.file} kind={picture.kind} /> : <p>{s.hook || 'No picture yet'}</p>}<OnCard id={s.id} /></div>}
    <div className="flags">{pole && !pole.gone && <span className="flag pole"><Tent size={12} />{pole.name}</span>}{s.kind === 'ending' && <span className="flag end"><Flag size={12} />Ending</span>}{s.cut === 'maybe' && <span className="flag" title="Can be cut"><Scissors size={12} /></span>}{s.cut === 'cut' && <span className="flag">Cut</span>}</div>
    {news && <b className="news" title={news === 'new' ? 'You have not read it yet' : 'Changed since you read it'} />}
    <div className="words">{s.kind === 'gap' && <span className="gap-tag"><CircleDashed size={13} />Gap</span>}<h3>{titleOf(s)}</h3>
      {s.onlyIf.length > 0 ? <p className="if"><Split size={12} />{whenLabel(d, s.onlyIf)}</p> : (picture || s.kind === 'gap') && s.hook ? <p>{s.hook}</p> : null}
      <footer>{learns.length > 0 && <span title={`The player learns: ${learns.map((x) => x.label + (x.tutorial ? ' (tutorial)' : '')).join(', ')}`}><GraduationCap size={13} /></span>}{s.need === 'optional' && <span>Optional</span>}{talk > 0 && <span><MessageSquare size={12} />{talk}</span>}{here.map((x) => <i key={x.id} className="dot" style={{ background: x.color }} title={`${x.name} is here`} />)}</footer></div>
    {options.length > 0 && <div className="options">{options.map((o) => <div key={o.id}><span>{o.label || 'Unnamed answer'}</span><Handle id={o.id} type="source" position={Position.Right} title="Drag to the scene this answer leads to" /></div>)}</div>}
  </div>;
});
const Band = memo(function Band({ data: { section: s, w, h, minutes, count }, selected }: NodeProps<BandNode>) {
  return <div className={cx('band', selected && 'selected')} data-tint={s.tint} style={{ width: w, height: h }}><header><h2>{s.title || 'Untitled section'}</h2><p>{s.hook}</p><small>{many(count, 'scene')}, {minutesLabel(minutes)}</small></header></div>;
});
const Heading = memo(function Heading({ data: { chapter: c, name, w, minutes, holds: what, empty }, selected }: NodeProps<ChapterNode>) {
  return <header className={cx('chapter-head', selected && 'selected')} style={{ width: w, height: CHAPTER }}>{c.title && <small>{name}</small>}<h2>{c.title || name}</h2><p>{c.hook}</p>
    {empty ? <button className="btn nodrag" onClick={(e) => { e.stopPropagation(); go({ page: addSection(c.story, c.id), side: true, tab: 'about' }); }}><Plus size={16} />Section</button> : <small className="sum">{what}, {minutesLabel(minutes)}</small>}</header>;
});
/** What happened before the story: a wide card on its own, not on the way of the player. */
const Before = memo(function Before({ data: { page: c, minutes }, selected }: NodeProps<BeforeNode>) {
  const d = useData(), cover = coverOf(d, c), picture = cover?.file ? { file: cover.file, kind: cover.kind } : digest(c.id).pictures[0]; useTexts();
  return <div className={cx('before-card', selected && 'selected')} style={{ height: BEFORE }}>{picture && <Pic thumb file={picture.file} kind={picture.kind} />}<div><small>{c.title ? `${chapterNumber(d, c)}, ${minutesLabel(minutes)}` : minutesLabel(minutes)}</small><h2>{c.title || chapterNumber(d, c)}</h2><p>{c.hook || digest(c.id).text.slice(0, 200)}</p></div></div>;
});
const Add = ({ data: { section, n } }: NodeProps<AddNode>) => <button className="add-card nodrag" aria-label="Add a scene here" title="Add a scene" onClick={() => go({ page: addScene(section, n), side: true, tab: 'about' })}><Plus size={20} /></button>;
const Mark = () => <div className="drop-mark" />;

/** Straight along a lane, square with round corners between lanes and rows. */
function route(sx: number, sy: number, tx: number, ty: number, gutter?: number): string {
  const r = 14, pts: [number, number][] = gutter !== undefined ? [[sx, sy], [sx + 32, sy], [sx + 32, gutter], [tx - 32, gutter], [tx - 32, ty], [tx, ty]] : Math.abs(sy - ty) < 1 ? [[sx, sy], [tx, ty]] : [[sx, sy], [tx - 32, sy], [tx - 32, ty], [tx, ty]];
  let out = `M${sx} ${sy}`;
  for (let i = 1; i < pts.length; i++) {
    const [x, y] = pts[i], n = pts[i + 1]; if (!n) { out += `L${x} ${y}`; break; }
    const [px, py] = pts[i - 1], a = Math.min(r, Math.hypot(x - px, y - py) / 2), b = Math.min(r, Math.hypot(n[0] - x, n[1] - y) / 2), m = Math.min(a, b);
    out += `L${x - Math.sign(x - px) * m} ${y - Math.sign(y - py) * m}Q${x} ${y} ${x + Math.sign(n[0] - x) * m} ${y + Math.sign(n[1] - y) * m}`;
  }
  return out;
}
const Thread = ({ sourceX, sourceY, targetX, targetY, data }: EdgeProps<FlowEdge<{ way: Way; gutter?: number }>>) => {
  const k = data!.way.kind, d = k === 'echo' ? `M${sourceX} ${sourceY}C${sourceX + 90} ${sourceY} ${targetX - 90} ${targetY} ${targetX} ${targetY}` : k === 'side' ? `M${sourceX - W / 2} ${sourceY + THREAD}V${targetY - THREAD}` : route(sourceX, sourceY, targetX, targetY, data!.gutter);
  return <BaseEdge path={d} className={`way ${k}`} interactionWidth={0} />;
};
const nodeTypes = { scene: Card, band: Band, chapter: Heading, before: Before, add: Add, mark: Mark }, edgeTypes = { way: Thread };

const isPage = (n: { type?: string }) => n.type === 'scene' || n.type === 'band' || n.type === 'chapter' || n.type === 'before';
interface Built { nodes: (SceneNode | BandNode | ChapterNode | BeforeNode | AddNode)[]; edges: FlowEdge<{ way: Way; gutter?: number }>[]; slots: { section: string; top: number; bottom: number; cards: { id: string; x: number }[] }[]; width: number; height: number }
function build(d: Data, story: string): Built {
  const scenes = [...d.scenes.values()].filter((s) => s.story === story && !s.gone), felt = scenes.flatMap((s) => digest(s.id).options.map((o): [string, string] => [o, s.id]));
  const { rows, edges } = layout(d, story, felt), nodes: Built['nodes'] = [], slots: Built['slots'] = [], place = new Map<string, { row: number; col: number }>(), bottoms: number[] = [];
  const width = Math.max(3, ...rows.map((r) => r.cols)) * (W + GAP) + ADD + PAD * 2;
  let y = 0;
  const heading = (c: Chapter) => {
    const own = sectionsIn(d, story, c.id), spots = rows.filter((r) => own.includes(r.section)).flatMap((r) => r.spots);
    nodes.push({ id: c.id, type: 'chapter', position: { x: 0, y }, data: { chapter: c, name: chapterNumber(d, c), w: width, holds: holds(d, c.id), minutes: spots.reduce((n, p) => n + minutesFor(d, p.scene), 0), empty: !own.length }, width, height: CHAPTER, draggable: false, zIndex: 0 }); y += CHAPTER + (own.length ? 0 : ROWS);
  };
  for (const c of contextOf(d, story)) { nodes.push({ id: c.id, type: 'before', position: { x: 0, y }, data: { page: c, minutes: minutesFor(d, c) }, width: Math.min(width, 3 * W + 2 * GAP), height: BEFORE, draggable: false, zIndex: 0 }); y += BEFORE + 28; }
  const waiting = chaptersOf(d, story);
  rows.forEach((r, row) => {
    // The heading of its chapter, and of the empty ones before it.
    if (r.section.chapter && waiting.some((c) => c.id === r.section.chapter)) for (let c = waiting.shift(); c; c = waiting.shift()) { heading(c); if (c.id === r.section.chapter) break; }
    const lanes: number[] = []; // tallest card of each lane
    for (const p of r.spots) lanes[p.lane] = Math.max(lanes[p.lane] ?? 0, tall(d, p.scene));
    const tops = lanes.map((_, i) => lanes.slice(0, i).reduce((a, h) => a + (h ?? 0) + LANE, 0)), h = HEAD + (lanes.length ? tops.at(-1)! + lanes.at(-1)! : COVER + TEXT) + PAD;
    nodes.push({ id: r.section.id, type: 'band', position: { x: 0, y }, data: { section: r.section, w: width, h, count: r.spots.length, minutes: r.spots.reduce((n, p) => n + minutesFor(d, p.scene), 0) }, width, height: h, draggable: false, zIndex: 0 });
    const cards = r.spots.map((p) => { const x = PAD + p.col * (W + GAP), hh = tall(d, p.scene); place.set(p.scene.id, { row, col: p.col }); nodes.push({ id: p.scene.id, type: 'scene', position: { x, y: y + HEAD + tops[p.lane] }, data: { scene: p.scene, tint: r.section.tint, h: hh }, width: W, height: hh, zIndex: 2 }); return { id: p.scene.id, x }; });
    nodes.push({ id: `add ${r.section.id}`, type: 'add', position: { x: PAD + (r.spots.length ? r.cols : 0) * (W + GAP), y: y + HEAD }, data: { section: r.section.id, n: r.spots.length }, draggable: false, selectable: false, zIndex: 1 });
    slots.push({ section: r.section.id, top: y, bottom: y + h, cards }); bottoms.push(y + h); y += h + ROWS;
  });
  waiting.forEach(heading);
  return {
    nodes, slots, width, height: y - ROWS, edges: edges.map((e, i) => {
      const a = place.get(e.from)!, b = place.get(e.to)!;
      return { id: `${e.kind} ${e.from} ${e.option ?? ''} ${e.to} ${i}`, source: e.from, target: e.to, sourceHandle: e.option && e.kind !== 'side' ? e.option : null, type: 'way', data: { way: e, gutter: a.row !== b.row ? bottoms[b.row - 1] + ROWS / 2 : undefined }, zIndex: 1, selectable: false };
    }),
  };
}

function Flow() {
  const d = useData(), u = useUi(), words = useTexts(), flow = useReactFlow(), far = useViewportStore((s) => s.transform[2] < 0.5), wrap = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<{ id: string; x: number; y: number } | null>(null), [hover, setHover] = useState(''), [mark, setMark] = useState<{ x: number; y: number; section: string; index: number } | null>(null);
  const built = useMemo(() => build(d, u.story), [d, u.story, words]);
  const nodes = useMemo(() => [...built.nodes.map((n) => ({ ...n, selected: n.id === u.page, ...(n.id === drag?.id ? { position: { x: drag.x, y: drag.y }, zIndex: 9, className: 'dragging' } : {}) })), ...(mark ? [{ id: 'mark', type: 'mark', position: { x: mark.x, y: mark.y }, data: {}, draggable: false, selectable: false, zIndex: 8 } as MarkNode] : [])], [built, u.page, drag, mark]);
  const edges = useMemo(() => built.edges.filter((e) => e.data!.way.kind !== 'echo' || [e.source, e.target].some((x) => x === u.page || x === hover)), [built, u.page, hover]);
  /** The place in the story under a point of the map. */
  const slotAt = (id: string, x: number, y: number) => {
    const row = built.slots.find((s) => y < s.bottom + ROWS / 2) ?? built.slots.at(-1); if (!row) return null;
    const order = scenesIn(d, row.section).map((s) => s.id), left = row.cards.filter((c) => c.id !== id && c.x + W / 2 < x).map((c) => order.indexOf(c.id)), index = left.length ? Math.max(...left) + 1 : 0, col = Math.max(-1, ...row.cards.filter((c) => c.id !== id && c.x + W / 2 < x).map((c) => Math.round((c.x - PAD) / (W + GAP))));
    return { section: row.section, index, x: PAD + (col + 1) * (W + GAP) - GAP / 2 - 2, y: row.top + HEAD - 8 };
  };
  // Opens as wide as a section, on the scene that is picked, or on the first section.
  const box = () => ({ w: wrap.current!.clientWidth, h: wrap.current!.clientHeight }), sheet = d.sheets.get(u.page), spots = () => built.nodes.filter((n) => (sheet && sheet.kind !== 'note' ? n.type === 'scene' && isThere(d, sheet.id, n.id) : n.id === u.page && n.type !== 'add')), started = useRef(false);
  const begin = () => {
    const { w, h } = box(), n = spots()[0], zoom = Math.max(0.6, Math.min(1, (w - 40) / built.width)), fits = built.width * zoom <= w;
    void flow.setViewport({ zoom, x: fits ? (w - built.width * zoom) / 2 : n?.type === 'scene' ? Math.min(20, w / 2 - (n.position.x + W / 2) * zoom) : 20, y: n ? Math.min(20, h * 0.35 - n.position.y * zoom) : 20 }); started.current = true;
  };
  useEffect(() => { // picked in the outline or found by the search: bring it into view
    const all = spots(), n = all[0]; if (!n || !started.current) return;
    const { w, h } = box(), v = flow.getViewport(), at = (n: (typeof all)[number]) => ({ x: n.position.x * v.zoom + v.x, y: n.position.y * v.zoom + v.y, wide: n.type === 'scene' ? W * v.zoom : 0 }), { x, wide } = at(n);
    if (all.every((n) => { const { x, y, wide } = at(n); return y < 0 || y > h - 120 || x + wide > w || (x < 0 && n.type === 'scene'); })) void flow.setViewport({ zoom: v.zoom, x: x < 0 || x + wide > w ? w / 2 - (n.position.x + W / 2) * v.zoom : v.x, y: h * 0.3 - n.position.y * v.zoom }, { duration: 220 });
  }, [u.page]);
  const connect = (c: Connection) => { if (c.sourceHandle && c.source !== c.target) setOnlyIf(c.target, c.sourceHandle, true); };
  return <div ref={wrap} className={cx('map', far && 'far')}>
    <ReactFlow nodes={nodes as Node[]} edges={edges} nodeTypes={nodeTypes as never} edgeTypes={edgeTypes as never} minZoom={0.08} maxZoom={1.6} onInit={begin} panOnScroll={false} zoomOnDoubleClick={false} nodeDragThreshold={5} selectNodesOnDrag={false} deleteKeyCode={null} multiSelectionKeyCode={null} selectionKeyCode={null} proOptions={{ hideAttribution: true }} onlyRenderVisibleElements
      onNodeContextMenu={(e, n) => { if (isPage(n)) menuFor(n.id)(e); }} onNodeClick={(_e, n) => { if (isPage(n)) go({ page: n.id, side: true }); }} onNodeDoubleClick={(_e, n) => { if (isPage(n)) go({ page: n.id, view: 'page' }); }} onPaneClick={() => go({ page: '' })}
      onNodeMouseEnter={(_e, n) => setHover(n.id)} onNodeMouseLeave={() => setHover('')}
      onNodeDrag={(_e, n) => { if (n.type !== 'scene') return; setDrag({ id: n.id, ...n.position }); setMark(slotAt(n.id, n.position.x + W / 2, n.position.y + 60)); }}
      onNodeDragStop={(_e, n) => { if (mark && n.type === 'scene') moveScene(n.id, mark.section, mark.index); setDrag(null); setMark(null); }}
      onConnect={connect} onConnectEnd={(e, s) => {
        if (s.isValid || !s.fromHandle?.id || !(e instanceof MouseEvent)) return; // dropped on nothing: a new scene behind this answer
        const at = flow.screenToFlowPosition({ x: e.clientX, y: e.clientY }), slot = slotAt('', at.x, at.y); if (slot) go({ page: addScene(slot.section, slot.index, { onlyIf: [s.fromHandle.id] }), side: true, tab: 'about' });
      }}>
      <MiniMap style={{ width: 160, height: 112 }} pannable zoomable position="bottom-right" ariaLabel="Overview" nodeClassName={(n) => (n.type === 'scene' ? 'mini-scene' : n.type === 'band' ? 'mini-band' : 'mini-none')} />
    </ReactFlow>
    <div className="map-tools"><IconButton icon={ZoomIn} label="Zoom in" onClick={() => void flow.zoomIn({ duration: 150 })} /><IconButton icon={ZoomOut} label="Zoom out" onClick={() => void flow.zoomOut({ duration: 150 })} /><IconButton icon={Maximize} label="See everything" onClick={() => { const { w, h } = box(), zoom = Math.max(0.08, Math.min(1, (w - 40) / built.width, (h - 92) / built.height)); void flow.setViewport({ zoom, x: (w - built.width * zoom) / 2, y: 18 }, { duration: 250 }); }} /><i /><button className="btn quiet" onClick={() => go({ page: addSection(u.story), side: true, tab: 'about' })}><Plus size={16} />Section</button><button className="btn quiet" onClick={() => go({ page: addChapter(u.story), side: true, tab: 'about' })}><Plus size={16} />Chapter</button></div>
    <div className="legend" aria-hidden><span><i className="l-thread" />The player’s way</span><span><i className="l-side" />Optional</span><span><i className="l-echo" />Felt later</span></div>
  </div>;
}
export const MapView = () => <ReactFlowProvider><Flow /></ReactFlowProvider>;
