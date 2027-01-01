// What the window may ask of the desktop process (src/main/preload.ts).
import type { Asks, Duty } from './assistant.ts';

export interface Prefs {
  name: string; color: string; theme: 'system' | 'light' | 'dark';
  /** When this person last read each page. */
  seen: Record<string, number>;
  /** Where to come back to. */
  story?: string; view?: 'map' | 'rhythm' | 'page'; page?: string; side?: boolean; outline?: boolean;
  /** Chapters, sections and lists closed in the outline. */
  folded?: string[];
  /** The height of the list of characters, locations and side notes. */
  shelves?: number;
  /** Notes to show while reading. */
  job?: 'all' | 'art' | 'level' | 'sound'; short?: boolean;
  /** No marks from the checker of the server, and the corrections that this person does not want. */
  unchecked?: boolean; ignored?: string[];
  /** Explanatory side notes are open while reading. */
  whys?: boolean;
  /** The keys that add an explanatory side note, if they are not the usual ones. */
  whyKey?: string;
  /** Characters, locations, words and side notes open in a second window. */
  second?: boolean;
  /** No updates by themselves: only with the button in the settings. */
  byHand?: boolean;
  /** Never look a word up online. */
  noLookup?: boolean;
}
/** The models of the server, for its settings. */
export interface Assistant { use: Record<Duty, string>; here: string[]; coming: { id: string; share: number } | null; problem: string; /** Memory of this computer, in GB. */ memory: number }
/** Where somebody right-clicked: what the menu offers there. */
export interface Point { /** The word, or the selected words. */ text: string; /** Short enough for a dictionary. */ word: boolean; /** A correction of the checker. */ fix?: string; /** This word is not in the dictionary. */ typo?: string; /** Words of the story, which the writers can explain. */ inText?: boolean }
export type WordAction = 'define' | 'explain' | 'add' | 'why' | 'fix' | 'learn' | { spell: string };
export interface Net {
  role: 'server' | 'client'; state: 'none' | 'connecting' | 'online' | 'offline'; problem: string; files: number;
  /** The database on this computer: when it was last written, and whether something changed since. */ savedAt: number; unsaved: boolean;
  /** The names of the models that the server has at work. */ ai: Record<Duty, string>;
  server?: { assistant: Assistant; port: number; adapter: string; adapters: { name: string; addresses: string[] }[]; computer: string; invite: string; folder: string; every: number; people: number; atLogin: boolean };
  link?: { host: string; port: number; joined: boolean; /** When the server last had everything from here, and when it last wrote its database. */ syncedAt: number; savedAt: number };
}
/** An update, downloaded and checked. `closing`: it is being installed, and this window closes by itself. */
export interface Release { version: string; notes: string; closing?: boolean }
/** What one window asks of the other: to show a sheet, to go to a page, or to explain some words. */
export type Across = { show: { story: string; sheet: string } } | { go: object } | { explain: { text: string; line: string; page: string } };
export interface Start { /** This is the second window, and what it shows. */ second?: { story: string; sheet: string }; release: Release | null; doc: Uint8Array; aware: Uint8Array | null; prefs: Prefs; version: string; updated: string; /** An update that did not go in. */ failed: string; net: Net }
export interface Bridge {
  load(): Promise<Start>;
  update(u: Uint8Array): void; aware(u: Uint8Array): void; prefs(p: Partial<Prefs>): void;
  /** Keeps a dropped or pasted file; answers its name in the media folder. */
  addFile(f: File): Promise<{ file: string; kind: 'image' | 'video' }>;
  server(p: { port?: number; adapter?: string; every?: number; atLogin?: boolean }): Promise<void>;
  /** Writes the database here, and on the server if it is connected. Answers where. */
  saveNow(): Promise<'server' | 'here'>;
  /** Asks the model of the server. The answer comes in pieces, then whole. */
  ask<K extends keyof Asks>(id: string, kind: K, ask: Asks[K], on?: (part: string) => void): Promise<string>;
  hush(id: string): void;
  assistant(p: { use?: Partial<Record<Duty, string>>; get?: string; cancel?: boolean; remove?: string }): Promise<void>;
  /** Looks one word up in Wiktionary: the page as it comes, or null if there is none. */
  lookUp(word: string, french: boolean): Promise<string | null>;
  /** The title and the picture of a YouTube video. */
  video(id: string): Promise<{ title: string; file: string }>;
  /** Those of these words that no dictionary has. */
  misspelled(words: string[]): Promise<string[]>;
  /** Before the menu of the right button opens. */
  point(p: Point | null): void;
  newKey(): Promise<void>; openFolder(): Promise<void>;
  /** An invitation, or a new address for the server already joined. `fresh` starts from an empty copy. */
  join(p: { invite?: string; host?: string; port?: number; fresh?: boolean }): Promise<{ other?: boolean }>;
  leave(): Promise<void>;
  checkUpdate(): Promise<{ version: string; notes: string } | null>;
  installUpdate(on: (share: number) => void): Promise<void>;
  other(x: Across): void;
  frame(back: string, ink: string): void; fullscreen(on: boolean): void;
  on(e: { update(u: Uint8Array): void; aware(u: Uint8Array): void; net(n: Net): void; file(f: string): void; conflicts(n: number): void; word(a: WordAction): void; prefs(p: Partial<Prefs>): void; release(r: Release | null): void; other(x: Across): void }): void;
}
/** The colors of people. A new install starts with one at random, so that teammates differ. */
export const COLORS = ['#2f6f9f', '#b8456b', '#8a7410', '#3b7f48', '#b3631c', '#6a55b8', '#b33a3a', '#1f7a78'];
