// The shape of the story: tension drawn like a canvas over its tentpoles, and the places where it sags.
import { useLayoutEffect, useRef, useState, type PointerEvent } from 'react';
import { CircleDashed, Tent } from 'lucide-react';
import { isThere } from '../core/cast.ts';
import { structure } from '../core/flow.ts';
import { chapterOf, coverOf, type Chapter } from '../core/model.ts';
import { Item, Menu, Pic, cx } from './bits.tsx';
import { onStage } from './Cast.tsx';
import { chapterName, titleOf } from './Outline.tsx';
import { menuFor } from './PageMenu.tsx';
import { HEATS, setPole } from './Side.tsx';
import { edit, go, useData, useUi } from './store.ts';

const TOP = 104, HIGH = 250, FOOT = TOP + HIGH;
const yOf = (heat: number) => FOOT - 26 - ((heat - 1) / 4) * (HIGH - 50);

export function Rhythm() {
  const d = useData(), u = useUi(), { scenes, held, gaps } = structure(d, u.story), box = useRef<HTMLDivElement>(null), [room, setRoom] = useState(900), [drag, setDrag] = useState<{ id: string; heat: number } | null>(null), star = d.sheets.get(u.page);
  useLayoutEffect(() => { const o = new ResizeObserver(([e]) => setRoom(e.contentRect.width)); o.observe(box.current!); return () => o.disconnect(); }, []);
  const step = Math.max(84, Math.min(180, (room - 80) / Math.max(1, scenes.length))), wide = Math.max(room - 2, step * scenes.length + 80), x = (i: number) => 40 + step * (i + 0.5), heat = (i: number) => (drag?.id === scenes[i].id ? drag.heat : scenes[i].heat);
  const pts = scenes.map((_, i) => [x(i), yOf(heat(i))]);
  // Cloth between two points hangs a little: the curve leaves and arrives flat.
  const cloth = pts.length ? `M${pts[0].join(' ')}` + pts.slice(1).map(([a, b], i) => { const [p, q] = pts[i], m = (p + a) / 2; return `C${m} ${q} ${m} ${b} ${a} ${b}`; }).join('') : '';
  const runs = scenes.reduce<{ chapter?: Chapter; n: number }[]>((l, s) => { const chapter = chapterOf(d, s.id), last = l.at(-1); if (last && last.chapter === chapter) last.n++; else l.push({ chapter, n: 1 }); return l; }, []);
  const ideal = (at: number) => 40 + step * 0.5 + at * step * Math.max(0, scenes.length - 1);
  const pull = (e: PointerEvent<SVGElement>, id: string) => {
    const svg = e.currentTarget.ownerSVGElement!, top = svg.getBoundingClientRect().top, at = (y: number) => Math.max(1, Math.min(5, Math.round(1 + ((FOOT - 26 - (y - top)) / (HIGH - 50)) * 4)));
    e.preventDefault(); go({ page: id }); let now = 0;
    const move = (m: globalThis.PointerEvent) => { now = at(m.clientY); setDrag({ id, heat: now }); }, up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); setDrag(null); if (now) edit(id, { heat: now }); };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
  };
  return <div className="rhythm"><div className="rhythm-scroll" ref={box}>
    {!scenes.length ? <p className="empty center">Add scenes first. Their tension draws the curve of the story here.</p> : <div style={{ width: wide }}>
      <svg width={wide} height={FOOT + 4} role="img" aria-label="Tension of each scene, in the order of the story">
        {HEATS.map((n, i) => <g key={n}><line className="grid" x1={0} x2={wide} y1={yOf(i + 1)} y2={yOf(i + 1)} /><text className="axis" x={6} y={yOf(i + 1) - 5}>{n}</text></g>)}
        <path className="cloth-fill" d={`${cloth}V${FOOT}H${pts[0][0]}Z`} />
        {held.map((h) => { const i = h.scene ? scenes.indexOf(h.scene) : -1, px = i >= 0 ? x(i) : ideal(h.pole.at); return <line key={h.pole.id} className={cx('pole', i < 0 && 'missing')} x1={px} x2={px} y1={i >= 0 ? yOf(heat(i)) : TOP + 14} y2={FOOT} />; })}
        <path className="cloth" d={cloth} />
        {scenes.map((s, i) => <circle key={s.id} data-tint={d.sections.get(s.section)?.tint} className={cx('knot', s.id === u.page && 'on', s.kind)} cx={x(i)} cy={yOf(heat(i))} r={s.pole ? 8 : 6} onPointerDown={(e) => pull(e, s.id)}><title>{`${titleOf(s)}: ${HEATS[heat(i) - 1]}. Drag up or down.`}</title></circle>)}
      </svg>
      <div className="poles" style={{ width: wide }}>{held.map((h, k) => { const i = h.scene ? scenes.indexOf(h.scene) : -1, px = i >= 0 ? x(i) : ideal(h.pole.at), off = h.at !== undefined && scenes.length > 6 && Math.abs(h.at - h.pole.at) > 0.15;
        return <div key={h.pole.id} className={cx('pole-tag', i < 0 && 'missing', h.early && 'early')} style={{ left: px, top: k % 2 ? 58 : 14 }}>{h.scene ? <button onClick={() => go({ page: h.scene!.id })} title={`${h.pole.help} ${off ? `Usually around ${Math.round(h.pole.at * 100)}% of the story, here ${Math.round(h.at! * 100)}%.` : ''}`}><Tent size={13} />{h.pole.name}{off && <small>{Math.round(h.at! * 100)}%, usually {Math.round(h.pole.at * 100)}%</small>}</button>
          : <Menu className="" title={h.pole.help} button={<><Tent size={13} />{h.pole.name}<small>Pick a scene</small></>}><p className="hint pad">{h.pole.help}</p>{scenes.filter((s) => !s.pole).map((s) => <Item key={s.id} onClick={() => setPole(s.id, h.pole.id)}>{titleOf(s)}</Item>)}</Menu>}</div>; })}</div>
      {runs.some((r) => r.chapter) && <div className="strip runs" style={{ paddingLeft: 40 }}>{runs.map((r, i) => <button key={i} disabled={!r.chapter} style={{ width: step * r.n - 8 }} onContextMenu={r.chapter && menuFor(r.chapter.id)} onClick={() => go({ page: r.chapter!.id, side: true })}>{r.chapter && chapterName(d, r.chapter)}</button>)}</div>}
      <div className="strip" style={{ paddingLeft: 40 }}>{scenes.map((s) => { const c = coverOf(d, s); return <button key={s.id} data-tint={d.sections.get(s.section)?.tint} className={cx('mini', s.id === u.page && 'on', s.kind, star && onStage(star) && !isThere(d, star.id, s.id) && 'away')} style={{ width: step - 8 }} onContextMenu={menuFor(s.id)} onClick={() => go({ page: s.id, side: true })} onDoubleClick={() => go({ page: s.id, view: 'page' })}>{c?.file ? <Pic thumb file={c.file} kind={c.kind} /> : <span className="pic none">{s.kind === 'gap' && <CircleDashed size={18} />}</span>}<b>{titleOf(s)}</b></button>; })}</div>
    </div>}</div>
    <section className="sags"><h2>{gaps.length ? 'Where the story sags' : 'Nothing sags'}</h2>{gaps.length ? <ul>{gaps.map((g, i) => <li key={i}>{g.scene ? <button onClick={() => go({ page: g.scene, side: true })}><CircleDashed size={15} />{g.text}</button> : <span>{g.pole ? <Tent size={15} /> : <CircleDashed size={15} />}{g.text}</span>}</li>)}</ul> : <p>Every tentpole has its scene, in order, and no gap is left open.</p>}<button className="btn quiet" onClick={() => go({ panel: 'poles' })}><Tent size={16} />Edit the tentpoles</button></section>
  </div>;
}
