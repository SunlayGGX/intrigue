import fs from 'node:fs';
import path from 'node:path';
import * as Y from 'yjs';

/** Writes next to the file, then swaps: a crash leaves the old one whole. */
export function writeSafe(file: string, data: string | Uint8Array) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const f = fs.openSync(`${file}.tmp`, 'w');
  try { fs.writeFileSync(f, data); fs.fsyncSync(f); } finally { fs.closeSync(f); }
  fs.renameSync(`${file}.tmp`, file);
}
/** Reads a file, or null if there is none. One that `parse` refuses is put aside, never overwritten. */
export function readSafe<T>(file: string, parse: (b: Buffer) => T): T | null {
  let b: Buffer;
  try { b = fs.readFileSync(file); } catch (e) { if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null; throw e; }
  try { return parse(b); } catch { fs.renameSync(file, `${file}.unreadable-${Date.now()}`); return null; }
}
export const readDoc = (file: string) => readSafe(file, (b) => { const d = new Y.Doc(); Y.applyUpdate(d, b); return d; }) ?? new Y.Doc();
export const writeDoc = (file: string, d: Y.Doc) => writeSafe(file, Y.encodeStateAsUpdate(d));
