// The writing area of a page, and its tools.
import { useEffect, useReducer, useRef, useState } from 'react';
import { Extension, type Editor as Core } from '@tiptap/core';
import Collaboration from '@tiptap/extension-collaboration';
import CollaborationCaret from '@tiptap/extension-collaboration-caret';
import { Placeholder } from '@tiptap/extensions';
import { EditorContent, NodeViewContent, NodeViewWrapper, ReactNodeViewRenderer, useEditor, type NodeViewProps } from '@tiptap/react';
import { AlignCenter, AlignLeft, AlignRight, Baseline, Bold, Check, ChevronDown, Clapperboard, Highlighter, ImagePlus, Italic, Link2, List, ListOrdered, MessageSquarePlus, Minus, Quote, RemoveFormatting, SpellCheck, Split, Strikethrough, Trash2, Underline } from 'lucide-react';
import { ySyncPluginKey, yUndoPluginKey } from '@tiptap/y-tiptap';
import type { DOMSerializer, Fragment } from '@tiptap/pm/model';
import { Plugin } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import type * as Y from 'yjs';
import { nextVoice, voicesOf } from '../core/cast.ts';
import { asText, pasted, someWords, wholeLines, withNames, withoutNames } from '../core/lines.ts';
import { newId, optionsOf, scenesOf } from '../core/model.ts';
import { called } from '../core/names.ts';
import { Picture, Speech, Variant, extensions } from '../core/schema.ts';
import { actsIn } from '../core/text.ts';
import { IconButton, Item, Menu, Pic, cx } from './bits.tsx';
import { Badge } from './Cast.tsx';
import { Field } from './Field.tsx';
import { mistakesIn, proof, reading } from './Proof.tsx';
import { names, remark as markNames, useNames } from './Names.tsx';
import { whenLabel } from './Prose.tsx';
import { aware, keepFile, kindOfPage, me, net, pickFiles, prefs, setPrefs, toast, touched, undo, useCell, useData, useUi } from './store.ts';

function PictureView({ node: { attrs: a }, updateAttributes, selected, deleteNode, editor }: NodeViewProps) {
  return <NodeViewWrapper as="figure" className={cx('in-text', selected && 'selected')} data-drag-handle>
    <Pic file={a.file} kind={a.kind} text={a.text} style={a.w && a.h ? { aspectRatio: `${a.w} / ${a.h}` } : undefined} />
    <div contentEditable={false} onKeyDown={(e) => e.stopPropagation()}><Field of={`${a.file}.text`} className="caption" value={a.text ?? ''} placeholder="Add a caption" label="Caption" onChange={(text) => updateAttributes({ text })} onEnter={() => editor.commands.focus()} /></div>
    <IconButton icon={Trash2} label="Remove from the text" className="float" onClick={deleteNode} />
  </NodeViewWrapper>;
}
/** Who says a line: one of the characters who are there, or a name that somebody types, such as a voice on the radio. Or nobody: a stage direction. */
function SpeechView({ node, updateAttributes, editor, getPos }: NodeViewProps) {
  const d = useData(), u = useUi(), page = u.page || u.story, who = node.attrs.who as string, act = !!node.attrs.act, is = called(d, u.story, 'character', who), people = voicesOf(d, page), there = ['scene', 'section', 'chapter', 'context'].includes(kindOfPage(d, page));
  const say = (name: string, act = false) => { undo.stopCapturing(); updateAttributes({ who: name.trim().toUpperCase(), act }); const at = getPos(); if (at !== undefined) editor.commands.focus(at + node.nodeSize - 1); };
  return <NodeViewWrapper className={cx('speech', act && 'act-line')}><div className="speaker" contentEditable={false}><Menu className="" button={act ? <Clapperboard size={15} /> : <>{who || 'WHO'}<ChevronDown size={12} /></>} label={act ? 'Stage direction: nobody speaks' : 'Who speaks'}>{(close) => <>
    {people.map((s) => <Item key={s.id} on={s.id === is} hint={s.id === is && <Check size={14} />} onClick={() => say(s.title)}><span className="whose"><Badge of={s} />{s.title}</span></Item>)}
    {!people.length && <p className="hint pad">{there ? 'Nobody is here yet. Add characters next to “Who”, above the text.' : 'There are no characters yet.'}</p>}
    <Item icon={Clapperboard} on={act} hint={act ? <Check size={14} /> : 'Nobody speaks'} onClick={() => say('', true)}>Stage direction</Item><hr />
    <form className="link-form" onSubmit={(e) => { e.preventDefault(); say(String(new FormData(e.currentTarget).get('who'))); close(); }}><input name="who" spellCheck={false} defaultValue={is ? '' : who} placeholder="Somebody else" aria-label="Name of somebody else" /><button className="btn main">Set</button></form></>}</Menu></div><NodeViewContent<'p'> as="p" /></NodeViewWrapper>;
}
function VariantView({ node, updateAttributes, editor, getPos }: NodeViewProps) {
  const d = useData(), when = node.attrs.when as string[];
  const unwrap = () => { const at = getPos(); if (at !== undefined) editor.chain().focus().insertContentAt({ from: at, to: at + node.nodeSize }, node.content.toJSON()).run(); };
  return <NodeViewWrapper as="section" className="variant"><div className="when" contentEditable={false}><Menu className="when-pick" button={<><Split size={13} />{whenLabel(d, when)}<ChevronDown size={13} /></>} label="Which answers show this passage"><OptionPicker value={when} onToggle={(id, on) => updateAttributes({ when: on ? [...when, id] : when.filter((x) => x !== id) })} /><hr /><Item icon={RemoveFormatting} onClick={unwrap}>Always show this passage</Item></Menu></div><NodeViewContent /></NodeViewWrapper>;
}
/** Every answer of the story, by scene, to tick. */
export function OptionPicker({ value, onToggle, not }: { value: string[]; onToggle(id: string, on: boolean): void; /** A scene that cannot depend on itself. */ not?: string }) {
  const d = useData(), { story } = useUi(), scenes = scenesOf(d, story).filter((s) => s.id !== not && optionsOf(d, s.id).length);
  if (!scenes.length) return <p className="hint pad">No choice in this story yet. Open the scene where the player chooses, and add answers under “Player choice”.</p>;
  return <div className="picker">{scenes.map((s) => <div key={s.id}><h4>{s.ask || s.title || 'Untitled'}</h4>{optionsOf(d, s.id).map((o) => { const on = value.includes(o.id); return <button type="button" key={o.id} role="checkbox" aria-checked={on} className={cx('item', on && 'on')} onClick={() => onToggle(o.id, !on)}><span className="tick">{on && <Check size={13} strokeWidth={3} />}</span><span>{o.label || 'Unnamed answer'}</span></button>; })}</div>)}</div>;
}

const FONTS = [['Literata', 'Literata Variable'], ['Instrument Sans', 'Instrument Sans Variable'], ['Fraunces', 'Fraunces Variable'], ['Lexend (easy to read)', 'Lexend Variable'], ['Atkinson Hyperlegible', 'Atkinson Hyperlegible'], ['Courier Prime (script)', 'Courier Prime'], ['Caveat (handwritten)', 'Caveat Variable']] as const;
const SIZES = ['13px', '15px', '18px', '22px', '28px', '36px', '48px'];
/** Readable on light and on dark. */
const INKS = ['#d9412c', '#b9791a', '#8a7a12', '#3f8a4d', '#1f8a8a', '#3b78b5', '#7a5cc4', '#c9527f', '#85808c'], MARKS = ['#f2d44c66', '#8fd39a66', '#8fc1f066', '#f3a3c466', '#f5b08a66', '#b9a4ee66'];

type OnRemark = (id: string, quote: string) => void;
function remarkIn(editor: Core, then: OnRemark) { const { from, to } = editor.state.selection, quote = editor.state.doc.textBetween(from, to, ' ').slice(0, 200), r = newId(); if (!quote.trim()) return; editor.chain().setMark('remark', { id: r }).run(); then(r, quote); }
export function Tools({ editor, onRemark }: { editor: Core; /** Words selected for a comment: its id, and the words. */ onRemark: OnRemark }) {
  const [, tick] = useReducer((n: number) => n + 1, 0), left = useCell(reading), off = !!useCell(prefs).unchecked, checker = useCell(net).ai.check, found = mistakesIn(editor);
  useEffect(() => { editor.on('transaction', tick); return () => void editor.off('transaction', tick); }, [editor]);
  const c = () => editor.chain().focus(), is = (n: string, a?: object) => editor.isActive(n, a), look = editor.getAttributes('textStyle'), empty = editor.state.selection.empty;
  const kind = is('heading', { level: 1 }) ? 'Title' : is('heading', { level: 2 }) ? 'Heading' : is('heading', { level: 3 }) ? 'Small heading' : is('speech', { act: true }) ? 'Direction' : is('speech') ? 'Dialogue' : is('blockquote') ? 'Quote' : 'Text';
  const font = FONTS.find(([, f]) => look.fontFamily?.includes(f))?.[0].replace(/ \(.*/, '') ?? 'Font';
  const [url, setUrl] = useState('');
  const link = (close: () => void) => { const s = url.trim(), href = !s ? '' : /^(https?:|mailto:)/i.test(s) ? s : /^[^\s@/]+@[^\s@]+$/.test(s) ? `mailto:${s}` : `https://${s}`; close(); if (!href) c().extendMarkRange('link').unsetLink().run(); else if (empty && !is('link')) c().insertContent({ type: 'text', text: s, marks: [{ type: 'link', attrs: { href } }] }).run(); else c().extendMarkRange('link').setLink({ href }).run(); };
  const picture = async () => { for (const f of await pickFiles()) try { c().insertContent({ type: 'picture', attrs: { ...(await keepFile(f)), text: '' } }).run(); } catch (e) { toast((e as Error).message, true); } };
  const b = (icon: typeof Bold, label: string, name: string, run: () => void) => <IconButton icon={icon} size={16} label={label} on={is(name)} onClick={run} />;
  return <div className="tools" role="toolbar" aria-label="Text format" onMouseDown={(e) => { if ((e.target as HTMLElement).closest('button') && !(e.target as HTMLElement).closest('[popover]')) e.preventDefault(); }}>
    <Menu className="pick" button={<><span>{kind}</span><ChevronDown size={14} /></>} label="Paragraph style">
      <Item on={kind === 'Text'} onClick={() => c().clearNodes().setParagraph().run()}>Text</Item>
      {([1, 2, 3] as const).map((level) => <Item key={level} on={is('heading', { level })} onClick={() => c().setHeading({ level }).run()}><b style={{ fontSize: 22 - level * 3 }}>{['Title', 'Heading', 'Small heading'][level - 1]}</b></Item>)}
      <Item on={kind === 'Dialogue'} hint="/Mira: …" onClick={() => c().setNode('speech', { act: false }).run()}>Dialogue</Item>
      <Item on={kind === 'Direction'} hint="Enter twice" onClick={() => c().setNode('speech', { who: '', act: true }).run()}>Stage direction</Item>
      <Item on={is('blockquote')} onClick={() => c().toggleBlockquote().run()}>Quote</Item>
    </Menu>
    <Menu className="pick" button={<><span>{font}</span><ChevronDown size={14} /></>} label="Font">{FONTS.map(([name, f]) => <Item key={f} on={look.fontFamily?.includes(f)} onClick={() => c().setFontFamily(`'${f}'`).run()}><span style={{ fontFamily: `'${f}'` }}>{name}</span></Item>)}<hr /><Item onClick={() => c().unsetFontFamily().run()}>Default font</Item></Menu>
    <Menu className="pick" button={<>{parseInt(look.fontSize) || 'Size'}<ChevronDown size={14} /></>} label="Font size">{SIZES.map((s) => <Item key={s} on={look.fontSize === s} onClick={() => c().setFontSize(s).run()}>{parseInt(s)}</Item>)}<hr /><Item onClick={() => c().unsetFontSize().run()}>Default size</Item></Menu>
    <i />
    {b(Bold, 'Bold (Ctrl+B)', 'bold', () => c().toggleBold().run())}{b(Italic, 'Italic (Ctrl+I)', 'italic', () => c().toggleItalic().run())}{b(Underline, 'Underline (Ctrl+U)', 'underline', () => c().toggleUnderline().run())}{b(Strikethrough, 'Strikethrough', 'strike', () => c().toggleStrike().run())}
    <Menu className="icon" button={<Baseline size={16} style={{ color: look.color }} />} label="Text color"><div className="swatches">{INKS.map((x) => <button key={x} type="button" aria-label={`Color ${x}`} style={{ background: x }} onClick={() => c().setColor(x).run()} />)}</div><Item onClick={() => c().unsetColor().run()}>Default color</Item></Menu>
    <Menu className="icon" button={<Highlighter size={16} />} label="Highlight"><div className="swatches">{MARKS.map((x) => <button key={x} type="button" aria-label={`Highlight ${x}`} style={{ background: x }} onClick={() => c().setBackgroundColor(x).run()} />)}</div><Item onClick={() => c().unsetBackgroundColor().run()}>No highlight</Item></Menu>
    <Menu className={cx('icon', is('link') && 'on')} button={<Link2 size={16} />} label="Link">{(close) => <form className="link-form" onSubmit={(e) => { e.preventDefault(); link(close); }}><input autoFocus defaultValue={editor.getAttributes('link').href ?? ''} placeholder="Paste a link" aria-label="Address of the link" onFocus={(e) => setUrl(e.target.value)} onChange={(e) => setUrl(e.target.value)} /><button className="btn main">Set link</button></form>}</Menu>
    <i />
    {b(List, 'Bullet list', 'bulletList', () => c().toggleBulletList().run())}{b(ListOrdered, 'Numbered list', 'orderedList', () => c().toggleOrderedList().run())}{b(Quote, 'Quote', 'blockquote', () => c().toggleBlockquote().run())}
    <Menu className="icon" button={editor.isActive({ textAlign: 'center' }) ? <AlignCenter size={16} /> : editor.isActive({ textAlign: 'right' }) ? <AlignRight size={16} /> : <AlignLeft size={16} />} label="Align">{([['left', AlignLeft], ['center', AlignCenter], ['right', AlignRight]] as const).map(([a, I]) => <Item key={a} icon={I} on={editor.isActive({ textAlign: a })} onClick={() => c().setTextAlign(a).run()}>{a[0].toUpperCase() + a.slice(1)}</Item>)}</Menu>
    <IconButton icon={Minus} size={16} label="Divider" onClick={() => c().setHorizontalRule().run()} />
    <IconButton icon={RemoveFormatting} size={16} label="Clear format" onClick={() => c().unsetAllMarks().clearNodes().run()} />
    <i />
    <IconButton icon={ImagePlus} size={16} label="Picture or video in the text" onClick={() => void picture()} />
    <IconButton icon={Split} size={16} label="Passage that depends on a choice" on={is('variant')} onClick={() => (is('variant') ? c().lift('variant').run() : c().wrapIn('variant').run())} />
    <IconButton icon={MessageSquarePlus} size={16} label="Comment the selected words" disabled={empty} onClick={() => remarkIn(editor, onRemark)} />
    {checker && <button type="button" className={cx('icon proofing', !off && 'on', left > 0 && 'busy')} aria-pressed={!off} aria-label="Mark mistakes" title={off ? 'Mark mistakes' : `${left ? `Reading, ${left} to go. ` : ''}${found ? `${found} to look at` : left ? '' : 'Nothing to correct'}. Click to hide the marks.`} onClick={() => setPrefs({ unchecked: !off })}><SpellCheck size={16} strokeWidth={1.8} />{!off && found > 0 && <small>{found}</small>}</button>}
  </div>;
}

const caret = (user: Record<string, string>) => { const c = document.createElement('span'), l = document.createElement('span'); c.className = 'caret'; c.style.borderColor = l.style.background = user.color; l.textContent = user.name; c.append(l); return c; };

/** Stage directions inside a line, in brackets, look like the ones between the lines. On screen only: the text does not change. */
const Acts = Extension.create({ name: 'acts', addProseMirrorPlugins: () => [new Plugin({ props: { decorations: ({ doc }) => {
  const l: Decoration[] = []; doc.descendants((n, at) => { if (n.type.name === 'speech') for (const x of actsIn(n.textBetween(0, n.content.size, undefined, '\n'))) l.push(Decoration.inline(at + 1 + x.from, at + 1 + x.to, { class: 'act' })); return !n.isTextblock; });
  return DecorationSet.create(doc, l);
} } })] });

/** The history belongs to the window: an editor that closes takes back only what it added to it. */
const Shared = Collaboration.extend({ addProseMirrorPlugins() {
  const all = this.parent!(), spec = all.find((p) => p.spec.key === yUndoPluginKey)!.spec, view = spec.view!, now = () => [...((undo as unknown as { _observers: Map<string, Set<never>> })._observers.get('stack-item-added') ?? [])];
  spec.view = (v) => { const had = new Set(now()), r = view(v), own = now().filter((f) => !had.has(f)); return { ...r, destroy() { r.destroy?.(); for (const f of own) undo.off('stack-item-added', f); } }; };
  return all;
} });

/** `id`: the page. `onUse`: its tools are somewhere else, for several texts; called when it is ready, and when somebody writes in it. */
export function Editor({ id, body, onRemark, onPick, onUse, focus, hint }: { id: string; body: Y.XmlFragment; /** Shown while it is empty. */ hint?: string; onRemark: OnRemark; onPick(remark: string): void; onUse?(editor: Core, writing: boolean): void; focus: string }) {
  const pick = useRef(onPick), soon = useRef(0), /** Does what is being copied go with the names of who speaks? */ withWho = useRef(true), d = useData(), now = useRef(d), find = useNames(id), all = useNames(), named = useRef(find), every = useRef(all); pick.current = onPick; now.current = d; named.current = find; every.current = all;
  const editor = useEditor({
    extensions: [
      ...extensions.map((e) => (e.name === 'picture' ? Picture.extend({ addNodeView: () => ReactNodeViewRenderer(PictureView) }) : e.name === 'speech' ? Speech.extend({ addNodeView: () => ReactNodeViewRenderer(SpeechView) }).configure({ next: (spoken) => nextVoice(now.current, id, spoken) }) : e.name === 'variant' ? Variant.extend({ addNodeView: () => ReactNodeViewRenderer(VariantView) }) : e)),
      Shared.configure({ fragment: body, yUndoOptions: { undoManager: undo } }),
      CollaborationCaret.configure({ provider: { awareness: aware }, user: { ...me() }, render: caret }),
      Placeholder.configure({ includeChildren: true, placeholder: ({ node: n }) => n.type.name === 'speech' ? (n.attrs.act ? 'What happens. Enter: back to normal text' : 'Words, or (an action). Enter: a stage direction') : hint ?? 'Write what happens. Drop pictures here. Type “/Mira: ” for a line of dialogue.' }),
      names(named), proof(every), Acts,
      Extension.create({ name: 'stamp', onUpdate({ transaction: t }) { if (t.getMeta(ySyncPluginKey)) return; clearTimeout(soon.current); soon.current = window.setTimeout(() => touched(id), 1200); } }),
    ],
    editorProps: {
      attributes: { class: 'prose', 'aria-label': 'Text', spellcheck: 'false' },
      handleClick: (_v, _p, e) => { const r = (e.target as HTMLElement).closest<HTMLElement>('[data-remark]'); if (r) pick.current(r.dataset.remark!); return false; },
      transformCopied: (s, v) => { withWho.current = !someWords(v.state.selection); return withWho.current ? wholeLines(s) : s; },
      clipboardSerializer: { serializeFragment: (f: Fragment, o?: object) => (withWho.current ? withNames : withoutNames).serializeFragment(f, o) } as DOMSerializer, clipboardTextSerializer: (s) => asText(s.content, withWho.current),
      transformPasted: (s, v) => pasted(s, v.state.selection),
      handlePaste: (v, e) => files(v.state.selection.from, e.clipboardData), handleDrop: (v, e, _s, moved) => !moved && files(v.posAtCoords({ left: e.clientX, top: e.clientY })?.pos ?? v.state.selection.from, e.dataTransfer),
    },
  }, [body]);
  function files(at: number, d: DataTransfer | null) {
    const l = [...(d?.files ?? [])]; if (!l.length || d?.types.includes('text/rtf')) return false; // Word also offers a picture of the text
    void (async () => { for (const f of l) try { const attrs = await keepFile(f); editor?.chain().insertContentAt(at, { type: 'picture', attrs: { ...attrs, text: '' } }).run(); } catch (e) { toast((e as Error).message, true); } })();
    return true;
  }
  useEffect(() => { if (focus) document.querySelector(`[data-remark="${CSS.escape(focus)}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, [focus, editor]);
  useEffect(() => { if (editor && !editor.isDestroyed) markNames(editor.view); }, [editor, find]);
  useEffect(() => { if (!editor || !onUse) return; const f = () => onUse(editor, true); onUse(editor, false); editor.on('focus', f); return () => void editor.off('focus', f); }, [editor]);
  if (!editor) return null;
  return <div className="editor">{!onUse && <Tools editor={editor} onRemark={onRemark} />}<EditorContent editor={editor} /></div>;
}
