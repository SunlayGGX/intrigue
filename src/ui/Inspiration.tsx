// What inspires a page, from the web: links, and videos that play here, from and to the moments that the writer chose.
import { useEffect, useId, useRef, useState } from 'react';
import { ExternalLink, Link2, MonitorPlay, Play, Repeat, Trash2 } from 'lucide-react';
import { clock, partOf, readLink, seconds } from '../core/links.ts';
import { inspirationsOf, type Inspiration } from '../core/model.ts';
import { IconButton, Pic, cx } from './bits.tsx';
import { Field } from './Field.tsx';
import { Told } from './Prose.tsx';
import { removed } from './Side.tsx';
import { Cell, addLinks, editLink, lookAt, remove, toast, useCell, useData, useUi } from './store.ts';

const HOST = 'https://www.youtube-nocookie.com';
/** Only one video plays at a time. */
const playing = new Cell('');

/** YouTube's own player. Nothing of it is loaded before somebody wants to see the video. Its `end` stops counting once it jumps, so the part is kept from here. */
function Player({ x, video, name, onRefused }: { x: Inspiration; video: string; name: string; /** YouTube wants an account first, or the owner of the video does not let it play elsewhere. */ onRefused(): void }) {
  const ref = useRef<HTMLIFrameElement>(null), now = useRef(x), [src] = useState(() => `${HOST}/embed/${video}?${new URLSearchParams({ autoplay: '1', enablejsapi: '1', playsinline: '1', rel: '0', start: String(partOf(x).from), origin: location.origin })}`); now.current = x;
  useEffect(() => {
    let heard = false; const tell = (m: object) => ref.current?.contentWindow?.postMessage(JSON.stringify(m), HOST), call = (func: string, ...args: unknown[]) => tell({ event: 'command', func, args });
    const hear = (e: MessageEvent) => {
      if (e.origin !== HOST || e.source !== ref.current?.contentWindow) return;
      heard = true; let info: { currentTime?: number; playerState?: number; videoData?: { errorCode?: unknown } } | undefined; try { const m = JSON.parse(e.data); info = m.info; if (m.event === 'onError' || info?.videoData?.errorCode) return onRefused(); } catch { return; }
      const { from, to } = partOf(now.current), over = !!to && (info?.currentTime ?? 0) >= to, loop = !!now.current.loop;
      if (!over && !(loop && info?.playerState === 0)) return;
      call('seekTo', from, true); call(loop ? 'playVideo' : 'pauseVideo');
    };
    // It answers only once it is ready, and says nothing before it was asked.
    window.addEventListener('message', hear); const ask = setInterval(() => (heard ? clearInterval(ask) : tell({ event: 'listening', id: 1, channel: 'widget' })), 250);
    return () => { clearInterval(ask); window.removeEventListener('message', hear); };
  }, []);
  return <iframe ref={ref} src={src} title={name} allow="autoplay; fullscreen; encrypted-media; picture-in-picture" />;
}

const Moment = ({ label, hint, value, onSet }: { label: string; hint: string; value?: number; onSet(n: number | undefined): void }) => <input key={value ?? ''} className="moment" aria-label={label} title={`${label}, as 1:20`} placeholder={hint} defaultValue={value === undefined ? '' : clock(value)} spellCheck={false}
  onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} onBlur={(e) => { const t = e.target.value.trim(), n = t ? seconds(t) : undefined; if (n === null) { toast('Write a moment of the video as 1:20 or 80.', true); e.target.value = value === undefined ? '' : clock(value); } else if (n !== value) onSet(n); }} />;

function One({ x, read }: { x: Inspiration; read?: boolean }) {
  const link = readLink(x.url), me = useId(), on = useCell(playing) === me, [refused, setRefused] = useState(false), name = x.label || link?.short || x.url, { from, to } = partOf(x), film = link?.video && !x.plain ? link.video : '', href = link && (link.video && from ? `${link.url}&t=${from}s` : link.url);
  const set = (c: Partial<Inspiration>, typed = false) => editLink(x, c, typed), when = (c: { from?: number; to?: number }) => { const n = { from: x.from, to: x.to, ...c }; if (n.to !== undefined && n.to <= (n.from ?? 0)) toast('The end has to come after the start.', true); set(c); };
  useEffect(() => () => { if (playing.value === me) playing.set(''); }, []);
  return <figure className={cx('inspire', film && 'film')}>
    {film && (on ? <><div className="screen"><Player x={x} video={film} name={name} onRefused={() => setRefused(true)} /></div>{refused && href && <p className="refused">YouTube does not play it here. <a href={href} target="_blank" rel="noreferrer">Watch it in the browser</a></p>}</> : <button type="button" className="screen" aria-label={`Play ${name}`} onClick={() => { playing.set(me); if (!x.file) void lookAt(x.id, film); }}>{x.file && <Pic thumb file={x.file} kind="image" />}<span className="play"><Play size={18} fill="currentColor" /></span>{(from > 0 || to > 0 || x.loop) && <small>{(from > 0 || to > 0) && `${clock(from)} to ${to ? clock(to) : 'the end'}`}{x.loop && <Repeat size={13} aria-label="Plays again and again" />}</small>}</button>)}
    <figcaption>{!film && <Link2 size={16} />}{read ? <a href={href || undefined} target="_blank" rel="noreferrer" title={x.url}>{x.label ? <Told text={x.label} of={`${x.id}.label`} /> : name}{!film && x.label && <small>{link?.short}</small>}</a>
      : <><Field of={`${x.id}.label`} value={x.label} label="What to look at" placeholder={link?.video ? 'What to look at' : link?.short} onChange={(v) => set({ label: v }, true)} />
        <span className="line">{film && <><Moment label="Start" hint="start" value={x.from} onSet={(n) => when({ from: n })} /><Moment label="End" hint="end" value={x.to} onSet={(n) => when({ to: n })} /><IconButton icon={Repeat} size={15} on={!!x.loop} label={x.loop ? 'Plays again and again' : 'Play again and again'} onClick={() => set({ loop: !x.loop || undefined })} /></>}
          {link?.video && <IconButton icon={MonitorPlay} size={15} on={!x.plain} label={x.plain ? 'Play it here' : 'Only show the link'} onClick={() => set({ plain: !x.plain || undefined })} />}{href && <a className="icon" href={href} target="_blank" rel="noreferrer" aria-label={`Open ${name} in the browser`} title={`${x.url}\nOpen in the browser`}><ExternalLink size={15} /></a>}<IconButton icon={Trash2} size={15} label={`Remove ${name}`} onClick={() => { remove('inspirations', x.id); removed('Link'); }} /></span></>}</figcaption></figure>;
}

/** `read`: only shows, and nothing at all without links. */
export function Inspirations({ id, read }: { id: string; read?: boolean }) {
  const all = inspirationsOf(useData(), id), { panel } = useUi(), films = all.filter((x) => !x.plain && readLink(x.url)?.video);
  useEffect(() => { if (!read) playing.set(''); }, [panel]); // the reader and the board cover the page
  if (read && !all.length) return null;
  const add = (box: HTMLInputElement, text: string) => { if (addLinks(id, text)) box.value = ''; };
  return <div className={cx('finds', read && 'shown')}>{films.length > 0 && <div className="films">{films.map((x) => <One key={x.id} x={x} read={read} />)}</div>}{all.filter((x) => !films.includes(x)).map((x) => <One key={x.id} x={x} read={read} />)}
    {!read && <input className="paste" aria-label="Add a link" placeholder="Paste a link: a YouTube video, or any page" spellCheck={false} onPaste={(e) => { const t = e.clipboardData.getData('text'); if (!e.currentTarget.value && t.split(/\s+/).some(readLink)) { e.preventDefault(); add(e.currentTarget, t); } }} onKeyDown={(e) => { if (e.key === 'Enter' && e.currentTarget.value.trim()) add(e.currentTarget, e.currentTarget.value); }} />}</div>;
}
