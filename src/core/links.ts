// Links to what inspires a page, as people paste them. A YouTube video can be played in the app, all of it or a part.

/** A moment of a video: “80”, “1:20”, “1:02:03” or “1m20s”. Null: none of these. */
export function seconds(s: string): number | null {
  const t = s.trim().toLowerCase(), m = /^(?:(\d+):)?(\d+):([0-5]?\d)$/.exec(t) ?? /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(t);
  if (!t) return null; if (/^\d+$/.test(t)) return Number(t);
  return m ? Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0) : null;
}
export const clock = (n: number) => { const h = Math.floor(n / 3600), m = Math.floor(n / 60) % 60, s = String(n % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`; };

export interface WebLink { url: string; /** Without what nobody reads: “example.com/boats”. */ short: string; /** The id of a YouTube video. */ video?: string; from?: number; to?: number }
/** Null: this is not the address of a page. */
export function readLink(s: string): WebLink | null {
  const t = s.trim(); if (!t || /\s/.test(t) || t.length > 2000) return null;
  let u: URL; try { u = new URL(/^[a-z][a-z\d+.-]*:/i.test(t) && !/^[^/]+:\d+(\/|$)/.test(t) ? t : `https://${t}`); } catch { return null; }
  if (!/^https?:$/.test(u.protocol) || !/[^.]\.[^.]/.test(u.hostname) || u.username) return null;
  const host = u.hostname.replace(/^(www|m|music)\./, ''), p = u.pathname.split('/').filter(Boolean), q = u.searchParams, short = (host + u.pathname).replace(/\/$/, '');
  const id = host === 'youtu.be' ? p[0] : /^youtube(-nocookie)?\.com$/.test(host) ? (p[0] === 'watch' ? q.get('v') : ['shorts', 'live', 'embed'].includes(p[0]) ? p[1] : '') : '';
  if (!id || !/^[\w-]{11}$/.test(id)) return { url: u.href, short };
  const at = (...names: string[]) => names.map((n) => seconds(q.get(n) ?? '')).find((n) => n) ?? undefined;
  return { url: `https://www.youtube.com/watch?v=${id}`, short: 'YouTube', video: id, from: at('t', 'start'), to: at('end') };
}
/** The part of a video that plays. An end before the start counts as none: two people can change them at the same time. */
export const partOf = (x: { from?: number; to?: number }) => { const from = x.from ?? 0; return { from, to: x.to && x.to > from ? x.to : 0 }; };
