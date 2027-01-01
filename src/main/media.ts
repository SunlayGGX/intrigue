// Pictures and videos, each stored once under the hash of its content: images/<hash>.png, videos/<hash>.mp4.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import * as Y from 'yjs';
import { TEXTS, bodyOf, table } from '../core/model.ts';

const TYPES: Record<string, string> = {
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', avif: 'image/avif', bmp: 'image/bmp',
  mp4: 'video/mp4', m4v: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime',
};
const EXT = Object.keys(TYPES).join('|'), NAME = new RegExp(`^[0-9a-f]{32}\\.(?:${EXT})$`), ANY = new RegExp(`\\b[0-9a-f]{32}\\.(?:${EXT})\\b`, 'g');
export const isMedia = (f: unknown): f is string => typeof f === 'string' && NAME.test(f);
export const typeOf = (f: string) => TYPES[f.slice(f.lastIndexOf('.') + 1)];
export const kindOf = (f: string) => typeOf(f).slice(0, 5) as 'image' | 'video';

export class Media {
  dir: string;
  constructor(dir: string) { this.dir = dir; fs.rmSync(path.join(dir, 'incoming'), { recursive: true, force: true }); }
  path(f: string) { return path.join(this.dir, `${kindOf(f)}s`, f); }
  has(f: string) { return fs.existsSync(this.path(f)); }
  /** Keeps a file. With `as`, only if its content is the one of that name. */
  async add(from: Readable, ext: string, as?: string): Promise<string> {
    if (!TYPES[ext]) throw new Error(`Intrigue cannot show .${ext} files. Pictures: PNG, JPEG, WebP, GIF, AVIF. Videos: MP4, WebM, MOV.`);
    const tmp = path.join(this.dir, 'incoming', crypto.randomUUID()), hash = crypto.createHash('sha256');
    fs.mkdirSync(path.dirname(tmp), { recursive: true });
    try {
      await pipeline(from, new Transform({ transform(c, _e, next) { hash.update(c); next(null, c); } }), fs.createWriteStream(tmp));
      const file = `${hash.digest('hex').slice(0, 32)}.${ext}`;
      if (as && as !== file) throw new Error('The file arrived damaged.');
      if (!this.has(file)) { fs.mkdirSync(path.dirname(this.path(file)), { recursive: true }); fs.renameSync(tmp, this.path(file)); }
      return file;
    } finally { fs.rmSync(tmp, { force: true }); }
  }
  addPath(p: string) { return this.add(fs.createReadStream(p), path.extname(p).slice(1).toLowerCase()); }
}

/** Every file the stories use. */
export function mediaIn(doc: Y.Doc): Set<string> {
  const out = new Set<string>();
  for (const t of ['pins', 'inspirations'] as const) for (const p of table(doc, t).values()) { const f = p.get('file'); if (!p.get('gone') && isMedia(f)) out.add(f); }
  for (const t of TEXTS) for (const id of table(doc, t).keys()) for (const f of bodyOf(doc, t, id)?.toString().match(ANY) ?? []) out.add(f);
  return out;
}
