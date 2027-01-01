// What can be done with a word or a passage: right-click on it, in any text of the story. The answer opens in a small card next to it.
import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { BookA, MessageCircleQuestion } from 'lucide-react';
import { languageOf } from '../core/assistant.ts';
import type { WordAction } from '../core/bridge.ts';
import { readBody, writeBody } from '../core/merge.ts';
import { WHY_KEY, keysOf } from '../core/keys.ts';
import { insert, newId, patch, type Comment } from '../core/model.ts';
import { called, finder } from '../core/names.ts';
import { schema } from '../core/schema.ts';
import { anchor, nthOf, type Place } from '../core/text.ts';
import { Item, cx } from './bits.tsx';
import { Field } from './Field.tsx';
import { Glance, OpenIt } from './Cast.tsx';
import { explain } from './Chats.tsx';
import { correct, learn } from './Proof.tsx';
import { Cell, act, addSheet, bodyFor, bridge, doc, go, me, net, now, prefs, rowOf, stamp, toast, ui, useCell, useData, useUi } from './store.ts';

export type Box = { left: number; top: number; width: number; height: number };
/** Where somebody right-clicked: a word, or the selected words. */
export interface Spot { text: string; /** Short enough for a dictionary. */ word: boolean; /** The passage around it. */ line: string; page: string; /** The page, or the part of it, whose text this is. */ body: string; box: Box; /** The card or the note that the words are in. */ inside?: Element; mistake?: HTMLElement; typo?: HTMLElement; /** In the text of a page. */ from?: Place; to?: Place; /** In a line of the story: which one, and which time that the words come there. */ field?: { of: string; nth: number } }

const TEXT = '[data-field], .prose, .field, .say-it h1, .say-it p, .say-it dd, .lobby h1, .lobby p, .papers p, .sheet p, .sheet dd, .glance p, .say p, .talk blockquote, .peek p, .answers b, .why-note, .reply';
const WORD = /[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu, BEFORE = /^(?:[cdjlmnst]|qu|jusqu|lorsqu|puisqu)['’](?=\p{L}{2})/iu;
/** The word at a place in a text, without “l’” in front or “’s” behind. */
function wordAt(s: string, at: number): [number, number] | null {
  // Next to a word is close enough: after the last one there is a full stop.
  const away = (m: RegExpExecArray) => Math.max(m.index - at, at - m.index - m[0].length, 0), m = [...s.matchAll(WORD)].sort((a, b) => away(a) - away(b))[0];
  if (m && away(m) <= 3) {
    const from = m.index + (BEFORE.exec(m[0])?.[0].length ?? 0), to = m.index + m[0].length - (/\p{L}['’]s$/u.test(m[0]) ? 2 : 0);
    return to > from ? [from, to] : null;
  }
  return null;
}
const letters = (e: Element) => { const l: Text[] = [], w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT); for (let n = w.nextNode(); n; n = w.nextNode()) { const x = n.parentElement!.closest('.caret, .why-at, .why-note, .when, figcaption'); if (!x || x.contains(e)) l.push(n as Text); } return l; };
const words = (e: Element) => letters(e).map((n) => n.data).join('');
const blockOf = (n: Node) => { let e = n instanceof HTMLElement ? n : n.parentElement!; while (e.parentElement && getComputedStyle(e).display.startsWith('inline')) e = e.parentElement; return e; };
const place = (n: Text, at: number): Place => { const b = blockOf(n), l = letters(b), block = words(b); return { block, at: l.slice(0, l.indexOf(n)).reduce((k, x) => k + x.length, at), nth: [...(b.closest('.prose') ?? b).querySelectorAll('p, h1, h2, h3, h4')].filter((x) => words(x) === block).indexOf(b) }; };

export const insideOf = (e: Element) => e.closest('.card-at, .note') ?? undefined;
/** The words under the mouse. Without a mouse: the selected ones, or the one at the caret. */
function spotAt(e?: MouseEvent): Spot | null {
  const sel = getSelection(), chosen = sel?.rangeCount ? sel.getRangeAt(0) : null, start = chosen?.startContainer, el = (e ? e.target : start instanceof Text ? start.parentElement : start) as HTMLElement | undefined; if (!el?.closest?.(TEXT)) return null;
  // A caret that nobody sees, or the page that the reader or the board covers.
  if (!e && ((chosen!.collapsed && !el.isContentEditable) || (el.closest('.app > .body') && document.querySelector('.read, .board')))) return null;
  const typo = el.closest<HTMLElement>('.typo') ?? undefined, line = el.closest<HTMLElement>('[data-field]');
  const page = el.closest<HTMLElement>('[data-page]')?.dataset.page || ui.value.page || ui.value.story, mistake = el.closest<HTMLElement>('.mistake') ?? undefined, body = el.closest<HTMLElement>('[data-body]')?.dataset.body ?? page;
  const make = (text: string, line: string, box: Box): Spot | null => (text.trim() ? { text: text.trim().slice(0, 2000), word: text.trim().length <= 60 && !/[.!?\n]/.test(text.trim()) && text.trim().split(/\s+/).length <= 4, line: line.slice(0, 4000), page, body, box, inside: insideOf(el), mistake, typo } : null);
  if (el instanceof HTMLInputElement) { const w = el.closest('.speech') && wordAt(el.value, el.selectionStart ?? 0); return w ? make(el.value.slice(...w), el.value, el.getBoundingClientRect()) : null; } // who speaks
  const inside = (r: DOMRect) => !e || e.clientX >= r.left - 2 && e.clientX <= r.right + 2 && e.clientY >= r.top - 2 && e.clientY <= r.bottom + 2;
  let range = chosen && !chosen.collapsed && [...chosen.getClientRects()].some(inside) ? chosen : null;
  if (!range) {
    const c = e ? document.caretPositionFromPoint(e.clientX, e.clientY) : { offsetNode: chosen!.startContainer, offset: chosen!.startOffset }, node = c?.offsetNode; if (!c || !node || (e && !(node instanceof Text))) return null;
    const all = letters(blockOf(node)); if (node instanceof Text && !all.includes(node)) return null;
    range = document.createRange(); range.setStart(node, c.offset); // a caret can also be between two pieces of text
    const w = wordAt(all.map((n) => n.data).join(''), all.reduce((k, n) => k + (n === node ? c.offset : range!.comparePoint(n, 0) < 0 ? n.length : 0), 0)); if (!w) return null;
    let n = 0;
    for (const t of all) { if (w[0] >= n && w[0] < n + t.length) range.setStart(t, w[0] - n); if (w[1] > n && w[1] <= n + t.length) range.setEnd(t, w[1] - n); n += t.length; }
  }
  const root = range.commonAncestorContainer instanceof Element ? range.commonAncestorContainer : range.commonAncestorContainer.parentElement!, part = letters(root).filter((t) => range!.intersectsNode(t)).map((t) => ({ t, a: t === range!.startContainer ? range!.startOffset : 0, z: t === range!.endContainer ? range!.endOffset : t.length })).filter((x) => x.z > x.a);
  if (!part.length) return null;
  const from = place(part[0].t, part[0].a), last = part.at(-1)!, to = place(last.t, last.z), rects = [...range.getClientRects()], spot = make(range === chosen ? sel!.toString() : part.map((x) => x.t.data.slice(x.a, x.z)).join(''), [...new Set(part.map((x) => blockOf(x.t)))].map(words).join('\n'), rects.find(inside) ?? range.getBoundingClientRect());
  const note = el.closest('.why-note'); // an explanation has lines of its own, and they can be explained too
  if (spot && line?.contains(root) && (!note || note.contains(line))) { const all = letters(line), i = all.indexOf(part[0].t); return { ...spot, field: { of: line.dataset.field!, nth: nthOf(all.map((n) => n.data).join(''), spot.text, all.slice(0, i).map((n) => n.data).join('') + part[0].t.data.slice(0, part[0].a)) } }; }
  return spot && (!line && !el.closest('.field, .why-note, .speech > b') && el.closest('.tiptap, .say-it .prose, .sheet .prose') ? { ...spot, from, to } : spot);
}

let spot: Spot | null = null;
type What = 'define' | 'add' | 'why';
interface Card { what: What; s: Spot; /** Where the keyboard goes back to. */ back?: HTMLElement }
/** One of each kind: a look at a definition does not close the note that somebody is writing. */
const cards = new Cell<Card[]>([]), put = (c: Card, old?: Card) => cards.set([...cards.value.filter((x) => x.what !== c.what && x !== old), c]);
export function onWord(a: WordAction) {
  const s = spot; if (!s) return;
  if (typeof a === 'object') { if (s.typo) correct(s.typo, a.spell); } else if (a === 'learn') { if (s.typo) learn(s.typo.dataset.word!); } else if (a === 'fix') { if (s.mistake) correct(s.mistake); } else if (a === 'explain') explain(s); else put({ what: a, s });
}
document.addEventListener('contextmenu', (e) => { if (e.defaultPrevented) return; spot = spotAt(e); bridge.point(spot && { text: spot.text, word: spot.word, fix: spot.mistake?.dataset.fix, typo: spot.typo?.dataset.word, inText: !!(spot.from || spot.field) }); });
// Before the texts and the reader see it: these keys can be theirs too.
window.addEventListener('keydown', (e) => {
  const keys = prefs.value.whyKey ?? WHY_KEY; if (keysOf(e) !== keys || document.querySelector('dialog:modal')) return;
  e.preventDefault(); if (e.repeat || (e.target as Element).closest?.('.write')) return;
  const s = spotAt(), sel = getSelection(), back = document.activeElement as HTMLElement; if (!s?.from && !s?.field) return toast(`Select words of the story first, then press ${keys}.`, true);
  const open = () => put({ what: 'why', s, back });
  // The caret goes behind the words, and the editor has to see it: whoever writes on afterwards must not replace them.
  if (sel!.isCollapsed) open(); else { document.addEventListener('selectionchange', open, { once: true }); sel!.collapseToEnd(); }
}, true);

/** A card at some words, over the page; next to what they are `inside` of. `stay`: somebody writes in it, so only its buttons and Escape close it. */
export function Float({ box, inside, label, onClose, stay, className, children }: { box: Box; inside?: Element; label: string; onClose(): void; stay?: boolean; className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null), shut = useRef(onClose), anchorName = `--at-${useId().replace(/\W/g, '')}`, [side] = useState(() => inside?.getBoundingClientRect()), { top, height } = box, { left, width } = side ?? box; shut.current = onClose;
  useLayoutEffect(() => { ref.current!.showPopover(); }, []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { if (e.defaultPrevented || ref.current !== [...document.querySelectorAll('.card-at:popover-open')].at(-1)) return; e.preventDefault(); e.stopPropagation(); shut.current(); } else if (!stay && !['Shift', 'Control', 'Alt', 'Meta', 'Tab'].includes(e.key) && !ref.current?.contains(e.target as Node)) shut.current(); };
    // Not on `scroll`: a picture that has just loaded moves the page too.
    const wheel = (e: Event) => { if (!stay && !ref.current?.contains(e.target as Node)) shut.current(); };
    document.addEventListener('keydown', key, true); document.addEventListener('wheel', wheel, { capture: true, passive: true });
    return () => { document.removeEventListener('keydown', key, true); document.removeEventListener('wheel', wheel, true); };
  }, []);
  return <><i style={{ position: 'fixed', left, top, width, height, pointerEvents: 'none', anchorName } as CSSProperties} />
    <div ref={ref} popover={stay ? 'manual' : 'auto'} className={cx('menu', 'card-at', side && 'next-to', className)} role={stay ? 'dialog' : 'group'} aria-label={label} style={{ positionAnchor: anchorName } as CSSProperties} onToggle={(e) => { if (e.newState === 'closed') shut.current(); }}>{children}</div></>;
}

// ---- Definition ----
interface Sense { part: string; text: string; /** The word that this is only a form of. */ base?: string }
const clean = (e: Element) => { const c = e.cloneNode(true) as Element; c.querySelectorAll('ul, ol, dl, style, sup, .sources').forEach((x) => x.remove()); return (c.textContent ?? '').replace(/\s+/g, ' ').trim(); };
function readEnglish(raw: string): Sense[] {
  const x = JSON.parse(raw) as { en?: { partOfSpeech: string; definitions: { definition: string }[] }[] };
  return (x.en ?? []).flatMap((g) => g.definitions.map((f): Sense => { const b = new DOMParser().parseFromString(f.definition, 'text/html').body; return { part: g.partOfSpeech, text: clean(b), base: b.querySelector('.form-of-definition-link a')?.textContent ?? undefined }; }).filter((s) => s.text).slice(0, 3));
}
function readFrench(raw: string): Sense[] {
  const page = new DOMParser().parseFromString((JSON.parse(raw) as { parse?: { text: string } }).parse?.text ?? '', 'text/html'), out: Sense[] = []; let ours = false, part = '';
  for (const e of page.querySelectorAll('h2, h3, ol')) {
    if (e.tagName === 'H2') ours = clean(e) === 'Français'; else if (e.tagName === 'H3') part = clean(e);
    else if (ours && !e.closest('li') && !e.classList.contains('references')) for (const li of [...e.children].slice(0, 3)) { const text = clean(li); if (text) out.push({ part, text, base: /^(?:pluriel|féminin|masculin|singulier|participe|(?:première|deuxième|troisième) personne)/i.test(text) ? [...li.querySelectorAll(':scope > a, :scope > i > a, :scope > bdi a')].at(-1)?.textContent ?? undefined : undefined }); }
  }
  return out;
}
interface Entry { title: string; note?: string; list: Sense[] }
const known = new Map<string, Promise<Entry | null>>();
/** The dictionary first asks in the language of the passage. The word alone goes out. */
function lookUp(word: string, line: string): Promise<Entry | null> {
  const french = languageOf(line || word) === 'French', key = `${french} ${word}`, old = known.get(key); if (old) return old;
  const read = async (w: string, fr: boolean) => { const raw = await bridge.lookUp(w, fr); return raw ? (fr ? readFrench : readEnglish)(raw) : []; };
  const p = (async () => {
    const low = word.toLowerCase();
    for (const fr of [french, !french]) for (const w of word !== low && word !== word.toUpperCase() ? [low, word] : [word]) {
      const list = await read(w, fr); if (!list.length) continue;
      const base = list[0].base, more = base && base !== w ? await read(base, fr).catch(() => []) : [];
      return more.length ? { title: base!, note: `${w}: ${list[0].text}`, list: more.slice(0, 5) } : { title: w, list: list.slice(0, 5) };
    }
    return null;
  })();
  known.set(key, p); p.catch(() => known.delete(key)); return p;
}

function Definition({ c }: { c: Card }) {
  const { s } = c;
  const d = useData(), u = useUi(), n = useCell(net), hit = finder(d, u.story)(s.text).find((x) => x.from === 0 && x.to === s.text.length), sheet = hit && d.sheets.get(hit.sheet), name = !!sheet && sheet.kind !== 'term';
  const [got, setGot] = useState<(Entry & { model?: string }) | null>(), [slow, setSlow] = useState('');
  useEffect(() => {
    if (name) return; const id = newId(); let dead = false; const set = (x: typeof got) => { if (!dead) setGot(x); };
    void (async () => {
      const book = await lookUp(s.text, s.line).catch(() => null); if (book || dead) return set(book);
      if (!n.ai.explain || sheet) return set(null);
      setSlow(`Not in the dictionary. Asking ${n.ai.explain}…`);
      const said = await bridge.ask(id, 'define', { word: s.text, line: s.line }).catch(() => '?');
      set(said.trim() === '?' || !said.trim() ? null : { title: s.text, model: n.ai.explain, list: said.split('\n').filter((l) => l.trim()).map((l) => { const m = /^\W*[[(]([^\])]+)[\])]\s*(.*)$/.exec(l); return { part: m?.[1] ?? '', text: m?.[2] ?? l }; }) });
    })();
    return () => { dead = true; bridge.hush(id); };
  }, []);
  return <><div className="define">
    {sheet && <Glance s={sheet} />}{sheet && !name && got && <hr />}
    {!name && (got ? <><h4>{got.title}</h4>{got.note && <p className="hint">{got.note}</p>}<ol>{got.list.map((x, i) => <li key={i}>{x.part && x.part !== got.list[i - 1]?.part && <em>{x.part}</em>}{x.text}</li>)}</ol><small>{got.model ? `Written by ${got.model} on your server. It can be wrong.` : 'Wiktionary'}</small></> : got === undefined ? <p className="hint" role="status">{slow || (sheet ? '' : `Looking up “${s.text}”…`)}</p> : !sheet && <p className="hint">{prefs.value.noLookup && !n.ai.explain ? 'Looking words up is off in your settings.' : `No definition found for “${s.text}”.`}</p>)}</div><hr />
    {sheet && <OpenIt s={sheet} />}<Item icon={MessageCircleQuestion} onClick={() => explain(s)}>What does it mean here?</Item>{!sheet && <Item icon={BookA} onClick={() => put({ what: 'add', s }, c)}>Add definition…</Item>}</>;
}

// ---- What the team adds ----
/** A word for the glossary, with its other forms. Pictures and more go on its page. */
function AddDefinition({ s, close }: { s: Spot; close(): void }) {
  const d = useData(), u = useUi(), id = called(d, u.story, 'term', s.text), had = id ? d.sheets.get(id) : undefined, [word, setWord] = useState(had?.title ?? s.text), [forms, setForms] = useState(had?.aka?.join(', ') ?? ''), [means, setMeans] = useState(had?.hook ?? '');
  const add = () => act(() => { const to = had?.id ?? addSheet('term'), aka = [...new Set(forms.split(',').map((x) => x.trim()).filter((x) => x && x !== word.trim()))]; patch(doc, 'sheets', to, { title: word.trim(), hook: means.trim(), aka: aka.length ? aka : undefined, ...stamp() }); return to; });
  return <form className="write" onSubmit={(e) => { e.preventDefault(); if (!word.trim()) return; add(); close(); toast(`“${word.trim()}” is in the glossary.`); }}>
    <h4>{had ? 'In the glossary' : 'Add to the glossary'}</h4>
    <label>Word<input spellCheck={false} value={word} onChange={(e) => setWord(e.target.value)} /></label>
    <label>Its other forms<input spellCheck={false} value={forms} placeholder="Plural, short form, other spelling…" onChange={(e) => setForms(e.target.value)} /></label>
    <label>What it means in this story<Field lines autoFocus className="draft" label="Meaning" placeholder="" value={means} onChange={setMeans} /></label>
    <div className="line"><button className="btn main" disabled={!word.trim()}>{had ? 'Save' : 'Add'}</button><button type="button" className="btn quiet" disabled={!word.trim()} onClick={() => { const to = add(); close(); go({ page: to, view: 'page', panel: '' }); }}>Add text or pictures</button><button type="button" className="btn quiet" onClick={close}>Cancel</button></div></form>;
}
/** Ties an explanation to the words, for whoever wants to know more. The story itself does not change. */
function explainWords(s: Spot, text: string): boolean {
  const say = (more: Partial<Comment>) => insert(doc, 'comments', { why: true, story: rowOf(now(), s.page)!.story, on: s.page, by: me().name, color: me().color, at: Date.now(), text, ...more });
  if (s.field) { act(() => say({ field: s.field!.of, nth: s.field!.nth || undefined, quote: s.text })); return true; }
  const f = bodyFor(s.body), id = newId(), next = f && s.from && s.to ? anchor(readBody(f), id, s.from, s.to) : null;
  if (!next) { toast('These words are not in the text any more.', true); return false; }
  act(() => { writeBody(schema, f!, next); say({ id, quote: s.text.slice(0, 300) }); });
  return true;
}
function AddWhy({ s, close }: { s: Spot; close(): void }) {
  const [text, setText] = useState('');
  return <form className="write" onSubmit={(e) => { e.preventDefault(); if (text.trim() && explainWords(s, text.trim())) close(); }}>
    <h4>Explanatory side note</h4><blockquote>{s.text}</blockquote>
    <Field lines autoFocus className="draft" label="The explanation" placeholder="Why does this happen? What drives them?" value={text} onChange={setText} />
    <p className="hint">Not part of the story. Readers see it only if they ask for it.</p>
    <div className="line"><button className="btn main" disabled={!text.trim()}>Add</button><button type="button" className="btn quiet" onClick={close}>Cancel</button></div></form>;
}

export function WordCard() {
  return <>{useCell(cards).map((c) => <One key={c.what} c={c} />)}</>;
}
function One({ c }: { c: Card }) {
  const { what, s } = c, close = () => { if (!cards.value.includes(c)) return; cards.set(cards.value.filter((x) => x !== c)); c.back?.focus({ preventScroll: true }); };
  return <Float key={what + s.box.left + s.box.top + s.text} box={s.box} inside={s.inside} label={what === 'define' ? `Definition of ${s.text}` : what === 'add' ? 'Add a definition' : 'Add an explanatory side note'} stay={what !== 'define'} onClose={close}>{what === 'define' ? <Definition c={c} /> : what === 'add' ? <AddDefinition s={s} close={close} /> : <AddWhy s={s} close={close} />}</Float>;
}
