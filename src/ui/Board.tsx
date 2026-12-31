// The free moodboard of a page: pictures, videos and notes, anywhere, at any size.
import { memo, useEffect, useMemo, useState, type DragEvent } from 'react';
import { NodeResizer, ReactFlow, ReactFlowProvider, useReactFlow, type Node, type NodeProps } from '@xyflow/react';
import { ImagePlus, LayoutGrid, Maximize, MessageSquare, StickyNote, Trash2, X } from 'lucide-react';
import { newId, patch, pinsOf, type Pin } from '../core/model.ts';
import { IconButton, Pic, cx, ratio } from './bits.tsx';
import { Field } from './Field.tsx';
import { titleOf } from './Outline.tsx';
import { JobPick, addNote, comment, removed, setJob } from './Side.tsx';
import { act, addFiles, doc, go, pickFiles, remove, rowOf, typing, useData, useUi } from './store.ts';

const NOTE = 210, WIDE = 320, sizeOf = (p: Pin) => p.size ?? (p.kind === 'note' ? NOTE : WIDE);
type PinNode = Node<{ pin: Pin }, 'pin'>;
const put = (id: string, p: Partial<Pin>) => act(() => patch(doc, 'pins', id, p));

const PinCard = memo(function PinCard({ data: { pin: p }, selected }: NodeProps<PinNode>) {
  const flow = useReactFlow();
  return <div data-page={p.on} className={cx('pin', p.kind, selected && 'selected')} data-job={p.job}>
    <NodeResizer isVisible={selected} minWidth={120} maxWidth={2400} keepAspectRatio={p.kind !== 'note'} onResizeEnd={(_e, r) => put(p.id, { x: r.x, y: r.y, size: Math.round(r.width) })} />
    {p.kind === 'note' ? <Field of={`${p.id}.text`} lines className="nodrag nowheel" autoFocus={!p.text} value={p.text} label="Note" onChange={(v) => typing(() => patch(doc, 'pins', p.id, { text: v }))} />
      : <><Pic file={p.file!} kind={p.kind} text={p.text} play={p.kind === 'video' && !selected} style={{ aspectRatio: ratio(p) }} />{(selected || p.text) && <Field of={`${p.id}.text`} className="caption nodrag" value={p.text} label="Caption" onChange={(v) => typing(() => patch(doc, 'pins', p.id, { text: v }))} />}</>}
    {selected && <div className="float nodrag"><JobPick value={p.job} onChange={(j) => setJob(p, j)} />{p.kind !== 'note' && <IconButton icon={MessageSquare} size={15} label="Comment" onClick={() => { go({ panel: '' }); comment({ on: p.on, id: newId(), quote: '', pin: p.id }); }} />}<IconButton icon={Maximize} size={15} label="Look closer" onClick={() => void flow.fitView({ nodes: [{ id: p.id }], duration: 250, padding: 0.1, maxZoom: 3 })} /><IconButton icon={Trash2} size={15} label="Remove" onClick={() => { remove('pins', p.id); removed(p.kind === 'note' ? 'Note' : 'Picture'); }} /></div>}
  </div>;
});
const nodeTypes = { pin: PinCard };

/** Places for the pins that nobody moved: four columns, the shortest one first. */
export function arrange(pins: Pin[], from = 0): Map<string, { x: number; y: number }> {
  const cols = Math.max(3, Math.min(6, Math.ceil(Math.sqrt(pins.length)))), foot = Array<number>(cols).fill(from), out = new Map<string, { x: number; y: number }>();
  for (const p of pins) { const c = foot.indexOf(Math.min(...foot)), w = sizeOf(p); out.set(p.id, { x: c * (WIDE + 20), y: foot[c] }); foot[c] += (p.kind === 'note' ? 40 + Math.ceil(p.text.length / 26) * 22 + 60 : Math.min(w, WIDE) / ratio(p) + (p.text ? 34 : 0)) + 20; }
  return out;
}

function Canvas({ on }: { on: string }) {
  const d = useData(), u = useUi(), flow = useReactFlow(), pins = pinsOf(d, on), [picked, setPicked] = useState(u.focus), [drag, setDrag] = useState<{ id: string; x: number; y: number } | null>(null);
  const nodes = useMemo(() => {
    const placed = pins.filter((p) => p.x !== undefined), foot = placed.length ? Math.max(...placed.map((p) => p.y! + (p.kind === 'note' ? 200 : sizeOf(p) / ratio(p)))) + 40 : 0, rest = arrange(pins.filter((p) => p.x === undefined), foot);
    return pins.map((p): PinNode => ({ id: p.id, type: 'pin', position: drag?.id === p.id ? { x: drag.x, y: drag.y } : p.x !== undefined ? { x: p.x, y: p.y! } : rest.get(p.id)!, data: { pin: p }, style: { width: sizeOf(p) }, selected: p.id === picked, zIndex: p.id === picked ? 10 : p.kind === 'note' ? 2 : 1 }));
  }, [d.pins, on, drag, picked]);
  useEffect(() => { const f = (e: ClipboardEvent) => { const l = [...(e.clipboardData?.files ?? [])]; if (l.length && !(e.target as HTMLElement).closest('input, .field')) { e.preventDefault(); const b = document.querySelector('.board-canvas')!.getBoundingClientRect(); void addFiles(on, l, flow.screenToFlowPosition({ x: b.x + b.width / 2 - 100, y: b.y + b.height / 2 - 100 })); } }; window.addEventListener('paste', f); return () => window.removeEventListener('paste', f); }, [on]);
  useEffect(() => { const f = (e: KeyboardEvent) => { if ((e.key === 'Delete' || e.key === 'Backspace') && picked && !(e.target as HTMLElement).closest('input, .field')) { remove('pins', picked); setPicked(''); removed('Pin'); } }; window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f); }, [picked]);
  const drop = (e: DragEvent) => { if (!e.dataTransfer.files.length) return; e.preventDefault(); e.stopPropagation(); void addFiles(on, e.dataTransfer.files, flow.screenToFlowPosition({ x: e.clientX, y: e.clientY })); };
  const middle = () => { const b = document.querySelector('.board-canvas')!.getBoundingClientRect(); return flow.screenToFlowPosition({ x: b.x + b.width / 2 - 100, y: b.y + b.height / 2 - 60 }); };
  return <div className="board-canvas" onDragOver={(e) => e.preventDefault()} onDrop={drop}>
    <ReactFlow nodes={nodes} edges={[]} nodeTypes={nodeTypes as never} minZoom={0.05} maxZoom={4} fitView fitViewOptions={{ padding: 0.08, maxZoom: 1, nodes: u.focus && d.pins.get(u.focus) ? [{ id: u.focus }] : undefined }} zoomOnDoubleClick={false} deleteKeyCode={null} multiSelectionKeyCode={null} selectionKeyCode={null} proOptions={{ hideAttribution: true }} nodeDragThreshold={3}
      onNodeClick={(_e, n) => setPicked(n.id)} onPaneClick={() => setPicked('')} onNodeDragStart={(_e, n) => setPicked(n.id)} onNodeDrag={(_e, n) => setDrag({ id: n.id, ...n.position })} onNodeDragStop={(_e, n) => { put(n.id, { x: Math.round(n.position.x), y: Math.round(n.position.y) }); setDrag(null); }} />
    <div className="map-tools"><button className="btn quiet" onClick={async () => void addFiles(on, await pickFiles(), middle())}><ImagePlus size={16} />Pictures or videos</button><button className="btn quiet" onClick={() => setPicked(addNote(on, middle()))}><StickyNote size={16} />Note</button><i />
      <IconButton icon={LayoutGrid} label="Tidy up" onClick={() => { const at = arrange(pins); act(() => at.forEach((p, id) => patch(doc, 'pins', id, p))); setTimeout(() => void flow.fitView({ duration: 250, padding: 0.08, maxZoom: 1 }), 50); }} /><IconButton icon={Maximize} label="See everything" onClick={() => void flow.fitView({ duration: 250, padding: 0.08, maxZoom: 1 })} /></div>
    {!pins.length && <p className="empty center"><ImagePlus size={28} strokeWidth={1.4} />Drop or paste pictures, videos and references here, straight from your browser or a folder.</p>}
  </div>;
}
export function Board() {
  const d = useData(), u = useUi(), on = u.page || u.story, row = rowOf(d, on);
  useEffect(() => { const f = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('[popover]:popover-open')) go({ panel: '' }); }; window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f); }, []);
  if (!row) return null;
  return <div className="board" role="dialog" aria-label="Moodboard"><header className="bar"><h2>{titleOf(row)}<small>Moodboard</small></h2><span className="grow" /><button className="btn main" onClick={() => go({ panel: '' })}><X size={16} />Done</button></header><ReactFlowProvider><Canvas key={on} on={on} /></ReactFlowProvider></div>;
}
