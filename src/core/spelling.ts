// Typos, in English and French. Chromium has a spell checker, but on Windows it hands English over to Windows, which does not answer for a single word: so Hunspell and its dictionaries come with the app.
import { loadModule } from 'hunspell-asm';

export interface Speller { /** Those of these words that no dictionary has. */ wrong(words: string[]): string[]; /** What a word could be. */ like(word: string): string[] }
/** `dictionaries`: the two files of each language. */
export async function speller(dictionaries: { aff: string; dic: string }[]): Promise<Speller> {
  const before = process.listeners('uncaughtException'), hunspell = await loadModule(), file = (s: string) => hunspell.mountBuffer(new TextEncoder().encode(s));
  for (const l of process.listeners('uncaughtException')) if (!before.includes(l)) process.off('uncaughtException', l); // the module adds one, which would hide the errors of the app
  const all = dictionaries.map((d) => hunspell.create(file(d.aff), file(d.dic)));
  return {
    // Capitals only: NPC, HUD, and people who shout.
    wrong: (words) => words.filter((w) => !(w.length > 1 && w === w.toUpperCase()) && !all.some((d) => d.spell(w))),
    // The languages take turns, best guess first.
    like: (word) => { const l = all.map((d) => d.suggest(word)); return [...new Set([0, 1, 2, 3, 4].flatMap((i) => l.map((x) => x[i]).filter(Boolean)))].slice(0, 5); },
  };
}
