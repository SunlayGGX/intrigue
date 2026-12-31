// Finds the characters, the locations and the words of the glossary in a text, also by a pseudonym or another form.
import { sheetsOf, type Data, type Sheet } from './model.ts';
import { fold } from './text.ts';

const plain = (s: string) => fold(s).replace(/[’ʼ]/g, "'").replace(/\s/g, ' ');
/** Capitals, accents and a remark such as “(radio)” do not count. */
export const bare = (name: string) => plain(name.replace(/\s*\(.*\)\s*$/, '')).trim();
/** Common at the start of a sentence, so never a name on their own. */
const COMMON = new Set(['the', 'old', 'young', 'big', 'little', 'lady', 'lord', 'and', 'from', 'los', 'las', 'les', 'une']);

interface Call { sheet: string; /** A single word: only a name when it has a capital, as in “Will” or “Hope”. */ capital: boolean }
/** Everything that a character, a location or a word goes by. Who comes first in the list keeps a name that two of them have. */
function callsOf(d: Data, story: string, kind: Sheet['kind']): Map<string, Call> {
  const all = sheetsOf(d, story, kind), calls = new Map<string, Call>(), person = kind === 'character';
  // A title of one word, such as “Captain”, is not a name: others can have it too.
  for (const s of all) for (const name of [s.title, ...(s.aka ?? []), ...(s.titles ?? []).filter((t) => bare(t).includes(' '))]) { const k = bare(name); if (k.length > 1 && !calls.has(k)) calls.set(k, { sheet: s.id, capital: person && !k.includes(' ') && /^\p{Lu}/u.test(name.trim()) }); }
  // “Mira” is enough for Mira Valen, unless there is another Mira.
  const parts = new Map<string, string[]>();
  if (person) for (const s of all) { const words = s.title.replace(/\(.*/, '').trim().split(/\s+/); if (words.length > 1) for (const w of new Set(words)) if (/^\p{Lu}[\p{L}'’-]{2,}$/u.test(w) && !COMMON.has(plain(w))) parts.set(plain(w), [...(parts.get(plain(w)) ?? []), s.id]); }
  for (const [k, ids] of parts) if (ids.length === 1 && !calls.has(k)) calls.set(k, { sheet: ids[0], capital: true });
  return calls;
}
/** The character, the location or the word that goes by this name. */
export const called = (d: Data, story: string, kind: Sheet['kind'], name: string) => callsOf(d, story, kind).get(bare(name))?.sheet;

export interface Named { from: number; to: number; sheet: string }
/** `self`: the page that the text is on, which does not have to point at itself. */
export function finder(d: Data, story: string, self = ''): (text: string) => Named[] {
  const calls = new Map([...callsOf(d, story, 'term'), ...callsOf(d, story, 'location'), ...callsOf(d, story, 'character')]); if (!calls.size) return () => [];
  // The longest first, so that “Lower station” wins over “Station”.
  const any = new RegExp(`(?<![\\p{L}\\p{N}])(?:${[...calls.keys()].sort((a, b) => b.length - a.length).map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})(?![\\p{L}\\p{N}])`, 'gu');
  return (text) => [...plain(text).matchAll(any)].flatMap((m) => {
    const { sheet, capital } = calls.get(m[0])!, from = m.index;
    return sheet === self || (capital && !/^\p{Lu}/u.test(text.slice(from, from + 2))) ? [] : [{ from, to: from + m[0].length, sheet }];
  });
}
