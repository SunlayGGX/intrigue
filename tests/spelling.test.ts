import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { speller } from '../src/core/spelling.ts';
import { wordsOf } from '../src/core/text.ts';

test('typos in English and French, and what they could be', async () => {
  const hooks = process.listenerCount('uncaughtException'), of = (l: string) => { const f = (x: string) => fs.readFileSync(`node_modules/dictionary-${l}/index.${x}`, 'utf8'); return { aff: f('aff'), dic: f('dic') }; };
  const s = await speller([of('en'), of('en-gb'), of('fr')]), wrong = (t: string) => s.wrong(wordsOf(t).map((w) => w.word)); assert.equal(process.listenerCount('uncaughtException'), hooks);
  assert.deepEqual(wrong('Isn’t it the NPC that greases the HUD? They’ve tehn seen many wrods, whith Mira’s grey colour. My color.'), ['tehn', 'wrods', 'whith']);
  assert.deepEqual(wrong('Aujourd’hui, l’œuvre d’Élise n’est peut-être qu’une fenêtre : elle s’assoit et mangge une pomme, là-haut. Y a-t-il des chevaux ?'), ['mangge']);
  assert.ok(s.like('wrods').includes('words')); assert.ok(s.like('mangge').includes('mange')); assert.ok(s.like('mangge').length <= 5);
});
