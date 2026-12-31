// What the window may ask of the desktop process (src/main/preload.ts).
export interface Prefs {
  name: string; color: string; theme: 'system' | 'light' | 'dark';
  /** When this person last read each page. */
  seen: Record<string, number>;
  /** Where to come back to. */
  story?: string; view?: 'map' | 'rhythm' | 'page'; page?: string; side?: boolean; outline?: boolean;
  /** Chapters and sections closed in the outline. */
  folded?: string[];
  /** Characters, locations and side notes opened in the list, and the height of that list. */
  open?: string[]; shelves?: number;
  /** Notes to show while reading. */
  job?: 'all' | 'art' | 'level' | 'sound'; short?: boolean;
}
export interface Net {
  role: 'server' | 'client'; state: 'none' | 'connecting' | 'online' | 'offline'; problem: string; files: number;
  /** The database on this computer: when it was last written, and whether something changed since. */ savedAt: number; unsaved: boolean;
  server?: { port: number; adapter: string; adapters: { name: string; addresses: string[] }[]; computer: string; invite: string; folder: string; every: number; people: number; atLogin: boolean };
  link?: { host: string; port: number; joined: boolean; /** When the server last had everything from here, and when it last wrote its database. */ syncedAt: number; savedAt: number };
}
export interface Start { doc: Uint8Array; aware: Uint8Array | null; prefs: Prefs; version: string; updated: string; net: Net }
export interface Bridge {
  load(): Promise<Start>;
  update(u: Uint8Array): void; aware(u: Uint8Array): void; prefs(p: Partial<Prefs>): void;
  /** Keeps a dropped or pasted file; answers its name in the media folder. */
  addFile(f: File): Promise<{ file: string; kind: 'image' | 'video' }>;
  server(p: { port?: number; adapter?: string; every?: number; atLogin?: boolean }): Promise<void>;
  /** Writes the database here, and on the server if it is connected. Answers where. */
  saveNow(): Promise<'server' | 'here'>;
  newKey(): Promise<void>; openFolder(): Promise<void>;
  /** An invitation, or a new address for the server already joined. `fresh` starts from an empty copy. */
  join(p: { invite?: string; host?: string; port?: number; fresh?: boolean }): Promise<{ other?: boolean }>;
  leave(): Promise<void>;
  checkUpdate(): Promise<{ version: string; notes: string } | null>;
  installUpdate(on: (share: number) => void): Promise<void>;
  frame(back: string, ink: string): void; fullscreen(on: boolean): void;
  on(e: { update(u: Uint8Array): void; aware(u: Uint8Array): void; net(n: Net): void; file(f: string): void; conflicts(n: number): void }): void;
}
/** The colors of people. A new install starts with one at random, so that teammates differ. */
export const COLORS = ['#2f6f9f', '#b8456b', '#8a7410', '#3b7f48', '#b3631c', '#6a55b8', '#b33a3a', '#1f7a78'];
