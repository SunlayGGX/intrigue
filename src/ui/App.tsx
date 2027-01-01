import { useEffect } from 'react';
import { Activity, AlertTriangle, BookOpen, ChevronDown, FileText, Map as MapIcon, PanelLeft, PanelRight, Plus, Redo2, Search as Glass, Settings as Gear, Sparkles, Undo2 } from 'lucide-react';
import { conflictsOf, isLive, storiesOf } from '../core/model.ts';
import { Face, IconButton, Item, Menu, Segments, cx } from './bits.tsx';
import { Board } from './Board.tsx';
import { nameOf } from './Cast.tsx';
import { MapView } from './MapView.tsx';
import { NameCard } from './Names.tsx';
import { MistakeCard } from './Proof.tsx';
import { WordCard } from './Words.tsx';
import { Outline, titleOf } from './Outline.tsx';
import { Page } from './Page.tsx';
import { PageMenu } from './PageMenu.tsx';
import { Conflicts, Poles, SearchPanel, Settings, Status, Trash, Welcome, example, newStory } from './Panels.tsx';
import { Read } from './Read.tsx';
import { Rhythm } from './Rhythm.tsx';
import { SheetRead, Shelves } from './Shelves.tsx';
import { Side } from './Side.tsx';
import { about, bridge, go, history, night, people, prefs, release, rowOf, saveNow, toast, toasts, undo, useCell, useData, useUi, type View } from './store.ts';

/** Fields of the shared document use the history of the app; the other ones keep their own. */
const own = (t: EventTarget | null) => { return !!(t as HTMLElement).closest?.('input, .field.draft'); };

/** The window buttons take the colors of the bar under them. `clear`: there is a picture there. */
function useFrame(clear: boolean) {
  const { theme } = useCell(prefs), dim = useCell(night) > 0;
  useEffect(() => { const m = matchMedia('(prefers-color-scheme: dark)'), f = () => { const dark = m.matches; bridge.frame(dim || clear ? '#00000000' : dark ? '#17161b' : '#f3f3f5', dim || dark ? '#eceaf1' : '#1d1b22'); }; f(); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, [clear, theme, dim]);
}
function Messages() {
  const notes = useCell(toasts);
  return <div className="toasts" role="status">{notes.map((t) => <p key={t.id} className={cx(t.bad && 'bad')}>{t.text}{t.undo && <button onClick={() => { undo.undo(); toasts.set(toasts.value.filter((x) => x.id !== t.id)); }}>Undo</button>}</p>)}</div>;
}
/** The second window: characters, locations, words and side notes to read, next to the scene that is open in the first one. */
export function Second() {
  const d = useData(), u = useUi(), s = isLive(d, u.sheet) ? d.sheets.get(u.sheet) : undefined, name = s ? nameOf(s) : 'Characters and places', story = d.stories.get(u.story)?.title; useFrame(false);
  useEffect(() => { document.title = [name, story].filter(Boolean).join(', '); }, [name, story]);
  return <div className="second"><header className="bar"><small>{story}</small></header><main>{s ? <SheetRead s={s} /> : <Shelves read page="" />}</main><NameCard /><WordCard /><Messages /></div>;
}

export function App() {
  const d = useData(), u = useUi(), here = useCell(people), h = useCell(history), update = useCell(release), stories = storiesOf(d), story = stories.find((s) => s.id === u.story), clashes = conflictsOf(d, u.story).length;
  useEffect(() => { if (!story && stories.length) go({ story: stories[0].id, page: '' }); }, [story, stories.length]);
  useEffect(() => { if (about.updated) toast(`Updated to Intrigue ${about.updated}.`); else if (about.failed) toast(`Intrigue ${about.failed} was not installed. Try again, or download it from the web site.`, true); }, []);
  useFrame(u.panel === 'read' && !u.beside);
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase(), c = e.ctrlKey || e.metaKey; if (!c || e.defaultPrevented) return;
      if (k === 's') void saveNow();
      else if (k === 'k' || (k === 'f' && !e.shiftKey)) go({ panel: 'search' });
      else if ((k === 'z' || k === 'y') && !own(e.target)) { if (k === 'y' || e.shiftKey) undo.redo(); else undo.undo(); }
      else if (k >= '1' && k <= '3' && !e.altKey) go({ view: (['map', 'rhythm', 'page'] as const)[Number(k) - 1] });
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f);
  }, []);
  const messages = <><Messages />{update?.closing && <div className="closing" role="alert"><b>Updating to Intrigue {update.version}</b><p>This window closes by itself. Windows may ask for your permission first.</p></div>}</>;
  if (!story) return <><header className="bar"><span className="grow" /><IconButton icon={Gear} label="Settings" onClick={() => go({ panel: 'settings' })} /></header><Welcome />{u.panel === 'settings' && <Settings />}{messages}</>;
  return <div className="app">
    <header className="bar"><IconButton icon={PanelLeft} on={u.outline} label="Outline" onClick={() => go({ outline: !u.outline })} />
      <Menu className="story-pick" button={<>{story.title || 'Untitled story'}<ChevronDown size={15} /></>} label="Stories">{stories.map((s) => <Item key={s.id} on={s.id === story.id} onClick={() => go({ story: s.id, page: '' })}>{s.title || 'Untitled story'}</Item>)}<hr /><Item icon={Plus} onClick={() => newStory()}>New story</Item><Item icon={Sparkles} onClick={() => void example().catch((e: Error) => toast(e.message, true))}>Example story</Item></Menu>
      <Segments<View> className="views" label="View" value={u.view} options={[{ id: 'map', name: 'Map', icon: MapIcon, hint: 'Ctrl+1' }, { id: 'rhythm', name: 'Rhythm', icon: Activity, hint: 'Ctrl+2' }, { id: 'page', name: 'Page', icon: FileText, hint: 'Ctrl+3' }]} onChange={(view) => go({ view })} />
      <span className="grow" />
      <IconButton icon={Undo2} label="Undo (Ctrl+Z)" disabled={!h.undo} onClick={() => undo.undo()} /><IconButton icon={Redo2} label="Redo (Ctrl+Y)" disabled={!h.redo} onClick={() => undo.redo()} />
      <button className="find" onClick={() => go({ panel: 'search' })}><Glass size={16} />Search<kbd>Ctrl K</kbd></button>
      {here.length > 0 && <div className="faces">{here.slice(0, 5).map((x) => { const r = x.page ? rowOf(d, x.page) : undefined; return <button key={x.id} title={r ? `${x.name}, in “${titleOf(r)}”` : x.name} onClick={() => { if (r) go({ story: r.story, page: r.id }); }}><Face name={x.name} color={x.color} title={x.name} /></button>; })}</div>}
      {clashes > 0 && <button className="btn warn" onClick={() => go({ panel: 'conflicts' })}><AlertTriangle size={16} />{clashes} to settle</button>}
      <Status />
      <button className="btn main read-it" onClick={() => go({ panel: 'read' })}><BookOpen size={16} />Read</button>
      <IconButton icon={PanelRight} on={u.side} label="Details" onClick={() => go({ side: !u.side })} /><IconButton icon={Gear} label="Settings" onClick={() => go({ panel: 'settings' })} /></header>
    <div className="body">{u.outline && <Outline />}<main className="view" key={u.view}>{u.view === 'map' ? <MapView key={u.story} /> : u.view === 'rhythm' ? <Rhythm /> : <Page />}</main>{u.side && <Side />}</div>
    {u.panel === 'search' && <SearchPanel />}{u.panel === 'settings' && <Settings />}{u.panel === 'conflicts' && <Conflicts />}{u.panel === 'trash' && <Trash />}{u.panel === 'poles' && <Poles />}{u.panel === 'board' && <Board />}{u.panel === 'read' && <Read />}
    <PageMenu /><NameCard /><WordCard /><MistakeCard />{messages}
  </div>;
}
