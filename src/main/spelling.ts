// The dictionaries, and the words that this person has added to them.
import { session } from 'electron';
import en from '../../node_modules/dictionary-en/index.dic?raw';
import enRules from '../../node_modules/dictionary-en/index.aff?raw';
import british from '../../node_modules/dictionary-en-gb/index.dic?raw';
import britishRules from '../../node_modules/dictionary-en-gb/index.aff?raw';
import fr from '../../node_modules/dictionary-fr/index.dic?raw';
import frRules from '../../node_modules/dictionary-fr/index.aff?raw';
import { speller, type Speller } from '../core/spelling.ts';

let loading: Promise<Speller> | undefined, ready: Speller | undefined;
const own = new Set<string>();
/** Those of these words that no dictionary has. The first question loads them. */
export async function misspelled(words: string[]) {
  loading ??= (async () => { for (const w of await session.defaultSession.listWordsInSpellCheckerDictionary()) own.add(w); return (ready = await speller([{ aff: enRules, dic: en }, { aff: britishRules, dic: british }, { aff: frRules, dic: fr }])); })();
  return (await loading).wrong(words.filter((w) => !own.has(w)));
}
export const like = (word: string) => ready?.like(word) ?? [];
/** Chromium keeps the list, and uses it in the few boxes that it checks itself. */
export function learn(word: string) { own.add(word); session.defaultSession.addWordToSpellCheckerDictionary(word); }
