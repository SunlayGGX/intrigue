// Copying dialogue: a line keeps who says it, in the app and in other programs.
import { DOMSerializer, Slice, type Fragment, type Node } from '@tiptap/pm/model';
import type { Selection } from '@tiptap/pm/state';
import { schema } from './schema.ts';

const isLine = (n?: Node | null) => n?.type.name === 'speech';
/** Only some words from inside one line: these go without a name. What is left out has to be more than a full stop. */
export function someWords({ $from, $to }: Selection): boolean {
  const n = $from.parent;
  return isLine(n) && $from.sameParent($to) && /[\p{L}\p{N}]/u.test(n.textBetween(0, $from.parentOffset) + n.textBetween($to.parentOffset, n.content.size));
}
/** Lines that stay lines: an open end would be joined with the words around it, and then somebody else says them. */
export function wholeLines({ content, openStart, openEnd }: Slice): Slice {
  const at = (depth: number, side: 'firstChild' | 'lastChild') => { let n = content[side]; for (let i = 1; i < depth; i++) n = n?.[side] ?? null; return depth && isLine(n) ? depth - 1 : depth; };
  return new Slice(content, at(openStart, 'firstChild'), at(openEnd, 'lastChild'));
}
/** One line in the middle of a sentence: only its words. Everywhere else it is a line of its own. */
export function pasted(s: Slice, { $from, $to }: Selection): Slice {
  const inside = $from.parent.isTextblock && $from.parentOffset > 0 && $to.parentOffset < $to.parent.content.size;
  return inside && !s.openStart && s.content.childCount === 1 && isLine(s.content.firstChild) ? new Slice(s.content, 1, 1) : s;
}

const name = (n: Node) => (isLine(n) && n.attrs.who ? `${n.attrs.who}: ` : '');
/** For programs that only take letters. */
export function asText(f: Fragment, names: boolean): string {
  const out: string[] = [];
  f.descendants((n) => { if (n.isTextblock) out.push((names ? name(n) : '') + n.textBetween(0, n.content.size, '', (x) => (x.type.name === 'hardBreak' ? '\n' : ''))); return !n.isTextblock; });
  return out.join('\n\n');
}
/** For Word and others: the name is written in front of the line. The app itself reads `data-who`, see Speech. */
export const withoutNames = DOMSerializer.fromSchema(schema), withNames = new DOMSerializer({ ...withoutNames.nodes, speech: (n) => (n.attrs.act ? ['p', { 'data-who': '', 'data-act': '', class: 'speech' }, 0] : ['p', { 'data-who': n.attrs.who, class: 'speech' }, ['b', name(n)], ['span', 0]]) }, withoutNames.marks);
