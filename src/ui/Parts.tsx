// What there is to say about a character or a monster, one subject at a time. Only the subjects that somebody added are there.
import { useState } from 'react';
import type { Editor as Core } from '@tiptap/core';
import { Plus, X } from 'lucide-react';
import { partsOf, type Data, type Part } from '../core/model.ts';
import { isBlank } from '../core/text.ts';
import { IconButton } from './bits.tsx';
import { Field } from './Field.tsx';
import { Editor, Tools } from './Editor.tsx';
import type { Find } from './Names.tsx';
import { Prose, Told, type Whys } from './Prose.tsx';
import { addPart, bodyFor, digest, edit, remove, useData, useTexts } from './store.ts';

/** The usual subjects, in the order they have on every page, and what to write there. */
const USUAL: [title: string, hint: string, ord: number][] = [
  ['Looks', 'Face, body, clothes, the detail that everybody remembers.', 1], ['Voice', 'How they sound, their words, what they never say.', 2], ['Personality', 'What they are like, alone and with others.', 3], ['Habits', 'What they do without thinking.', 4],
  ['Likes', 'Food, music, weather, small pleasures.', 4.3], ['Dislikes', 'What they avoid, what ruins their day.', 4.6],
  ['Skills', 'What they can do, and what they cannot.', 5], ['Past', 'What happened to them before the story.', 6], ['Goals', 'What they want, and what they really need.', 7], ['Fears', 'What they run away from.', 8], ['Relationships', 'Who counts for them, and how it shows.', 9], ['Secrets', 'What the others do not know.', 10]];
/** Those of a monster. Both are there from the start: see `addSheet`. */
const MONSTER: typeof USUAL = [['Description', 'What it looks like, how it moves, what it does to the player. Drop pictures here.', 1], ['Lore', 'Where it comes from, what people tell about it.', 2]];
const blank = (id: string) => isBlank(digest(id).json);
const like = (a: string, b: string) => a.trim().toLowerCase() === b.toLowerCase();

export function Parts({ id, ...rest }: { id: string } & Pick<Parameters<typeof Editor>[0], 'onRemark' | 'onPick' | 'focus'>) {
  const d = useData(), usual = d.sheets.get(id)?.kind === 'monster' ? MONSTER : USUAL, parts = partsOf(d, id), [fresh, setFresh] = useState(''), [active, setActive] = useState(''), [texts, setTexts] = useState<Record<string, Core>>({}); useTexts();
  // A text from before there were subjects stays on top, for as long as it is open.
  const [old, setOld] = useState(false); if (!old && !blank(id)) setOld(true);
  const all = [...(old ? [{ id, title: '' }] : []), ...parts], tool = [active, ...all.map((p) => p.id)].filter((x) => all.some((p) => p.id === x)).map((x) => texts[x]).find((e) => e && !e.isDestroyed);
  const add = (title: string, ord: number) => setFresh(addPart(id, title, ord));
  return <div className="parts">
    {tool && <Tools editor={tool} onRemark={rest.onRemark} />}
    {all.map((p) => <section key={p.id} className="part" data-body={p.id}>
      {p.id !== id && <header><Field of={`${p.id}.title`} value={p.title} label="Subject" autoFocus={p.id === fresh && !p.title} onEnter={() => texts[p.id]?.view.focus()} onChange={(title) => edit(p.id, { title }, true)} />{blank(p.id) && <IconButton icon={X} size={15} label={`Remove ${p.title || 'this subject'}`} onClick={() => remove('parts', p.id)} />}</header>}
      <Editor {...rest} id={id} body={bodyFor(p.id)!} hint={usual.find(([t]) => like(p.title, t))?.[1] ?? 'Write here. Drop pictures here.'} onUse={(e, writing) => { setTexts((t) => (t[p.id] === e ? t : { ...t, [p.id]: e })); if (writing) setActive(p.id); else if (p.id === fresh && p.title) e.commands.focus(); }} />
    </section>)}
    <div className="part-add" role="group" aria-label="Add a subject">{usual.map(([t, hint, ord]) => !parts.some((p) => like(p.title, t)) && <button key={t} title={hint} onClick={() => add(t, ord)}><Plus size={13} />{t}</button>)}<button onClick={() => add('', Math.max(usual.length, ...parts.map((p) => p.ord)) + 1)}><Plus size={13} />Other</button></div>
  </div>;
}
/** The same, to read: a subject without a word is not there. */
export const PartsRead = ({ id, data, ...rest }: { id: string; data: Data; find?: Find; whys?: Whys }) => <>{partsOf(data, id).filter((p: Part) => !blank(p.id)).map((p) => <section key={p.id} className="part" data-body={p.id}><h4><Told text={p.title} of={`${p.id}.title`} bare /></h4><Prose blocks={digest(p.id).json.content ?? []} data={data} {...rest} /></section>)}</>;
