// Small pieces used everywhere.
import { useEffect, useId, useLayoutEffect, useRef, useState, type ButtonHTMLAttributes, type CSSProperties, type ReactNode } from 'react';
import { ImageOff, Play, X, type LucideIcon } from 'lucide-react';
import type { Pin } from '../core/model.ts';
import { arrived } from './store.ts';

export const cx = (...l: (string | false | undefined | null)[]) => l.filter(Boolean).join(' ');

/** An icon button always has a name: `label` is read aloud and shown as a tooltip. */
export function IconButton({ icon: I, label, on, size = 18, className, ...p }: { icon: LucideIcon; label: string; on?: boolean; size?: number } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" className={cx('icon', on && 'on', className)} aria-label={label} title={label} aria-pressed={on} {...p}><I size={size} strokeWidth={1.8} /></button>;
}

/** A button that opens a small panel under it. The panel closes on a click elsewhere, or on Escape. */
export function Menu({ button, label, children, className, align = 'start', title }: { button: ReactNode; label?: string; title?: string; children: ReactNode | ((close: () => void) => ReactNode); className?: string; align?: 'start' | 'end' }) {
  const id = useId(), ref = useRef<HTMLDivElement>(null), anchor = `--m${id.replace(/[^\w]/g, '')}`, [open, setOpen] = useState(false);
  useEffect(() => { const e = ref.current!, f = (x: Event) => setOpen((x as ToggleEvent).newState === 'open'); e.addEventListener('toggle', f); return () => e.removeEventListener('toggle', f); }, []);
  const close = () => ref.current?.hidePopover();
  return <>
    <button type="button" className={className ?? 'pick'} popoverTarget={id} aria-label={label} title={title ?? label} aria-expanded={open} style={{ anchorName: anchor } as CSSProperties}>{button}</button>
    <div ref={ref} id={id} popover="auto" className={cx('menu', align)} style={{ positionAnchor: anchor } as CSSProperties}>{open && (typeof children === 'function' ? children(close) : children)}</div>
  </>;
}
export function Item({ icon: I, children, onClick, on, danger, hint, disabled }: { icon?: LucideIcon; children: ReactNode; onClick(): void; on?: boolean; danger?: boolean; hint?: ReactNode; disabled?: boolean }) {
  return <button type="button" disabled={disabled} className={cx('item', on && 'on', danger && 'danger')} onClick={(e) => { onClick(); (e.currentTarget.closest('[popover]') as HTMLElement | null)?.hidePopover(); }}>{I && <I size={16} strokeWidth={1.8} />}<span>{children}</span>{hint && <small>{hint}</small>}</button>;
}

export function Dialog({ title, onClose, children, wide, className, bare }: { title: string; onClose(): void; children: ReactNode; wide?: boolean; className?: string; bare?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current!.showModal(); }, []);
  return <dialog ref={ref} aria-label={title} className={cx('dialog', wide && 'wide', className)} onCancel={(e) => { if (e.target === ref.current) { e.preventDefault(); onClose(); } }} onMouseDown={(e) => { if (e.target === ref.current) onClose(); }}>
    {bare ? children : <><header><h2>{title}</h2><IconButton icon={X} label="Close" onClick={onClose} /></header><div className="dialog-body">{children}</div></>}
  </dialog>;
}

/** A few choices, one of them on. */
export function Segments<T extends string>({ value, options, onChange, label, className }: { value: T; options: { id: T; name: string; icon?: LucideIcon; hint?: string }[]; onChange(v: T): void; label: string; className?: string }) {
  return <div className={cx('segments', className)} role="radiogroup" aria-label={label}>{options.map(({ id, name, icon: I, hint }) =>
    <button key={id} type="button" role="radio" aria-checked={id === value} title={hint} className={cx(id === value && 'on')} onClick={() => onChange(id)}>{I && <I size={16} strokeWidth={1.8} />}{name}</button>)}</div>;
}

/** Text that grows with its content. Keeps what is typed while somebody else's change comes in elsewhere. */
export function Field({ value, onChange, placeholder, label, className, lines, onEnter, autoFocus, onBlur, name }: { value: string; onChange(v: string): void; placeholder?: string; label: string; className?: string; /** Holds a name: no spell check. */ name?: boolean; /** Enter makes a new line. */ lines?: boolean; onEnter?(): void; autoFocus?: boolean; onBlur?(): void }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { if (autoFocus) ref.current!.focus(); }, [autoFocus]);
  // A controlled textarea loses the caret when the value comes back later than the key: set it by hand.
  useLayoutEffect(() => { const e = ref.current!; if (e.value !== value) { const at = e.selectionStart, mine = document.activeElement === e; e.value = value; if (mine) e.setSelectionRange(at, at); } }, [value]);
  return <textarea ref={ref} rows={1} spellCheck={!name} defaultValue={value} className={cx('field', className)} aria-label={label} placeholder={placeholder ?? label} onBlur={onBlur}
    onChange={(e) => onChange(lines ? e.target.value : e.target.value.replace(/\s*\n\s*/g, ' '))} onKeyDown={(e) => { if (e.key === 'Enter' && !lines && !e.nativeEvent.isComposing) { e.preventDefault(); if (onEnter) onEnter(); else e.currentTarget.blur(); } if (e.key === 'Escape') { e.stopPropagation(); e.currentTarget.blur(); } }} />;
}

/** A picture or a video of the media folder. One that has not arrived yet appears as soon as it does. */
export function Pic({ file, kind, text = '', thumb, className, play, onClick, style }: { file: string; kind: string; text?: string; thumb?: boolean; className?: string; /** The video plays by itself, silently. */ play?: boolean; onClick?(): void; style?: CSSProperties }) {
  const [missing, setMissing] = useState(false), [, again] = useState(0);
  useEffect(() => { setMissing(false); }, [file]);
  useEffect(() => { const f = (e: Event) => { if ((e as CustomEvent).detail === file) { setMissing(false); again((n) => n + 1); } }; arrived.addEventListener('file', f); return () => arrived.removeEventListener('file', f); }, [file]);
  if (missing) return <div className={cx('pic missing', className)} style={style} title="Its owner has not shared it yet, or you are offline"><ImageOff size={20} strokeWidth={1.6} /><span>Not on this computer yet</span></div>;
  if (kind === 'video') return <div className={cx('pic video', className)} style={style} onClick={onClick}>
    <video key={file} src={`app://media/${file}${thumb ? '#t=0.1' : ''}`} preload="metadata" muted={thumb || play} autoPlay={play} loop={play} controls={!thumb && !play} playsInline aria-label={text || 'Video'} onError={() => setMissing(true)} />{thumb && <span className="play"><Play size={16} fill="currentColor" /></span>}</div>;
  return <img className={cx('pic', className)} style={style} src={`app://${thumb ? 'thumb' : 'media'}/${file}`} alt={text} draggable={false} decoding="async" onClick={onClick} onError={() => setMissing(true)} />;
}
/** Shape of a pin, before its file is there. */
export const ratio = (p: Pick<Pin, 'w' | 'h'>) => (p.w && p.h ? p.w / p.h : 1.5);

export const Face = ({ name, color, title }: { name: string; color: string; title?: string }) => <span className="face" style={{ background: color }} title={title ?? name}>{(name.match(/\p{L}|\p{N}/u)?.[0] ?? '?').toUpperCase()}</span>;

const units: [Intl.RelativeTimeFormatUnit, number][] = [['day', 864e5], ['hour', 36e5], ['minute', 6e4]], rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
export function ago(t: number) { const d = t - Date.now(); if (d < -6048e5) return new Date(t).toLocaleDateString('en', { day: 'numeric', month: 'short', year: 'numeric' }); for (const [u, n] of units) if (-d >= n) return rtf.format(Math.round(d / n), u); return 'just now'; }
/** Draws again from time to time, for what says how long ago. */
export function useClock() { const [, tick] = useState(0); useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 15e3); return () => clearInterval(t); }, []); }
