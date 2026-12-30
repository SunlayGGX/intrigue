// The list of sections and scenes, on the left. Drag to reorder.
import { useState, type DragEvent } from 'react';
import { CircleDashed, Flag, MessageSquare, Plus, Scissors, Split, Tent, Trash2 } from 'lucide-react';
import { commentsOn, optionsOf, scenesIn, sectionsOf, type Scene } from '../core/model.ts';
import { IconButton, cx } from './bits.tsx';
import { addScene, addSection, go, moveScene, moveSection, newsOf, people, prefs, useCell, useData, useUi } from './store.ts';

/** How a scene weighs in the story, in one glyph: on the thread, beside it, or missing. */
export const Bead = ({ scene: s }: { scene: Scene }) => s.kind === 'gap' ? <CircleDashed size={13} className="bead gap" /> : s.kind === 'ending' ? <Flag size={13} className="bead end" fill="currentColor" /> : <span className={cx('bead', s.need === 'optional' && 'hollow', s.cut === 'cut' && 'out')} />;
export const titleOf = (s: { title: string; kind?: string }) => s.title || (s.kind === 'gap' ? 'Something is missing' : 'Untitled');

type Drag = { kind: 'scene' | 'section'; id: string };
export function Outline() {
  const d = useData(), u = useUi(), p = useCell(prefs), here = useCell(people), [drag, setDrag] = useState<Drag | null>(null), [over, setOver] = useState('');
  const sections = sectionsOf(d, u.story), story = d.stories.get(u.story);
  const zone = (kind: Drag['kind'], key: string, drop: (after: boolean) => void) => ({
    onDragOver: (e: DragEvent<HTMLElement>) => { if (drag?.kind !== kind) return; e.preventDefault(); e.stopPropagation(); const r = e.currentTarget.getBoundingClientRect(); setOver(`${key} ${e.clientY > r.top + r.height / 2 ? 'after' : 'before'}`); },
    onDrop: (e: DragEvent<HTMLElement>) => { if (drag?.kind !== kind) return; e.preventDefault(); e.stopPropagation(); const r = e.currentTarget.getBoundingClientRect(); drop(e.clientY > r.top + r.height / 2); setDrag(null); setOver(''); },
  });
  const grab = (x: Drag) => ({ draggable: true, onDragStart: (e: DragEvent) => { e.stopPropagation(); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', ''); setDrag(x); }, onDragEnd: () => { setDrag(null); setOver(''); } });
  const mark = (key: string) => (over === `${key} before` ? 'drop-before' : over === `${key} after` ? 'drop-after' : '');
  if (!story) return null;
  return <nav className="outline" aria-label="Outline">
    <button className={cx('row story', u.page === story.id && 'on')} onClick={() => go({ page: story.id, view: 'page' })}><span>{story.title || 'Untitled story'}</span></button>
    <div className="outline-list">{sections.map((s, i) => {
      const scenes = scenesIn(d, s.id);
      return <section key={s.id} data-tint={s.tint}>
        <div className={cx('row head', u.page === s.id && 'on', mark(s.id))} {...grab({ kind: 'section', id: s.id })} {...zone('section', s.id, (after) => moveSection(drag!.id, i + (after ? 1 : 0)))}
          onDragOverCapture={(e) => { if (drag?.kind === 'scene') { e.preventDefault(); setOver(`${s.id} in`); } }} onDropCapture={(e) => { if (drag?.kind === 'scene') { e.preventDefault(); moveScene(drag.id, s.id, 0); setDrag(null); setOver(''); } }}>
          <button onClick={() => go({ page: s.id })}><i className="dot" /><span>{s.title || 'Untitled section'}</span></button>
          <IconButton icon={Plus} size={15} label={`Add a scene to ${s.title || 'this section'}`} onClick={() => go({ page: addScene(s.id, scenes.length) })} />
        </div>
        {scenes.map((x, k) => {
          const news = newsOf(p, x), talk = commentsOn(d, x.id).filter((c) => !c.done && !c.re).length, who = here.filter((q) => q.page === x.id);
          return <button key={x.id} className={cx('row scene', u.page === x.id && 'on', x.cut === 'cut' && 'cut', mark(x.id))} onClick={() => go({ page: x.id })} onDoubleClick={() => go({ page: x.id, view: 'page' })} {...grab({ kind: 'scene', id: x.id })} {...zone('scene', x.id, (after) => moveScene(drag!.id, s.id, k + (after ? 1 : 0)))}>
            <Bead scene={x} /><span className={cx(!x.title && 'faint')}>{titleOf(x)}</span>
            <small>{who.map((q) => <i key={q.id} className="dot" style={{ background: q.color }} title={`${q.name} is here`} />)}{x.pole && !d.poles.get(x.pole)?.gone && <Tent size={13} aria-label="Tentpole" />}{optionsOf(d, x.id).length > 0 && <Split size={13} aria-label="Player choice" />}{x.cut === 'maybe' && <Scissors size={12} aria-label="Can be cut" />}{talk > 0 && <em title={`${talk} open comments`}><MessageSquare size={12} />{talk}</em>}{news && <b className="news" title={news === 'new' ? 'You have not read it yet' : 'Changed since you read it'} />}</small>
          </button>;
        })}
      </section>;
    })}</div>
    <footer><button className="btn quiet" onClick={() => go({ page: addSection(u.story) })}><Plus size={16} />Section</button><IconButton icon={Trash2} size={16} label="Deleted pages" onClick={() => go({ panel: 'trash' })} /></footer>
  </nav>;
}
