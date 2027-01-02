// The rich text of a page. Shared by the editor and by the merge in the desktop process, so nothing here needs a screen.
import { Mark, Node, getSchema, mergeAttributes, textblockTypeInputRule, type Extensions } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import TextAlign from '@tiptap/extension-text-align';
import { TextStyleKit } from '@tiptap/extension-text-style';

/** A picture or video of the media folder, inside the text. */
export const Picture = Node.create({
  name: 'picture', group: 'block', atom: true, draggable: true,
  addAttributes: () => ({ file: { default: '' }, kind: { default: 'image' }, w: { default: null }, h: { default: null }, text: { default: '' } }),
  parseHTML: () => [{ tag: 'figure[data-file]', getAttrs: (e) => ({ file: e.dataset.file, kind: e.dataset.kind, w: Number(e.dataset.w) || null, h: Number(e.dataset.h) || null, text: e.textContent ?? '' }) }],
  renderHTML: ({ node: { attrs: a } }) => ['figure', { 'data-file': a.file, 'data-kind': a.kind, 'data-w': a.w, 'data-h': a.h }, a.text],
});

/** A line said by somebody, or a stage direction between the lines: then nobody says it (`act`). Not a node of its own, because an older version takes nodes that it does not know out of the shared text. Typing "/Mira: " at the start of a paragraph makes one; without the slash it stays a text. */
export const SAYS = /^\/(\p{L}[\p{L}\p{N} .'’()-]{0,30}): $/u;
export const Speech = Node.create<{ /** Who speaks after these, the last one being the latest. */ next(spoken: string[]): string }>({
  name: 'speech', group: 'block', content: 'inline*', defining: true,
  addOptions: () => ({ next: (spoken) => spoken.at(-1) ?? '' }),
  addAttributes: () => ({ act: { default: false, parseHTML: (e) => e.hasAttribute('data-act'), renderHTML: (a) => (a.act ? { 'data-act': '' } : {}) }, who: { default: '', parseHTML: (e) => e.getAttribute('data-who') ?? '', renderHTML: (a) => ({ 'data-who': a.who }) } }),
  // Also what somebody copied from the reader: the name is in front of the words there.
  parseHTML: () => [{ tag: '[data-who] > b', ignore: true, priority: 61 }, { tag: '[data-who]', priority: 60, contentElement: (e) => (e as HTMLElement).querySelector('p') ?? (e as HTMLElement) }],
  renderHTML: ({ HTMLAttributes }) => ['p', mergeAttributes(HTMLAttributes, { class: 'speech' }), 0],
  addInputRules() { return [textblockTypeInputRule({ find: SAYS, type: this.type, getAttributes: (m) => ({ who: m[1].trim().toUpperCase() }) })]; },
  addKeyboardShortcuts() {
    return {
      // The next character speaks. On an empty line, nobody does: a stage direction. On an empty stage direction, the dialogue is over.
      Enter: () => {
        const { $from, empty } = this.editor.state.selection, line = $from.parent; if (line.type !== this.type) return false;
        if (empty && !line.childCount) return line.attrs.act ? this.editor.commands.setNode('paragraph') : this.editor.commands.updateAttributes(this.type, { who: '', act: true });
        if (empty && !$from.parentOffset) return false; // makes room above
        return this.editor.commands.command(({ tr }) => {
          tr.deleteSelection(); const at = tr.selection.from, spoken: string[] = [];
          tr.doc.nodesBetween(0, at, (n) => { if (n.type === this.type && n.attrs.who) spoken.push(n.attrs.who); });
          tr.split(at, 1, [{ type: this.type, attrs: { who: this.options.next(spoken), act: false } }]).scrollIntoView(); return true;
        });
      },
      // Takes back what Enter did; the first line turns back into a paragraph.
      Backspace: () => { const { $from, empty } = this.editor.state.selection; return $from.parent.type === this.type && empty && !$from.parentOffset && $from.node(-1).maybeChild($from.index(-1) - 1)?.type !== this.type && this.editor.commands.setNode('paragraph'); },
    };
  },
});

/** A passage that only plays after some answers. */
export const Variant = Node.create({
  name: 'variant', group: 'block', content: 'block+', defining: true,
  addAttributes: () => ({ when: { default: [], parseHTML: (e) => (e.getAttribute('data-when') ?? '').split(' ').filter(Boolean), renderHTML: (a) => ({ 'data-when': a.when.join(' ') }) } }),
  parseHTML: () => [{ tag: 'section[data-when]' }],
  renderHTML: ({ HTMLAttributes }) => ['section', HTMLAttributes, 0],
});

/** The words a comment is about. */
export const Remark = Mark.create({
  name: 'remark', excludes: '', inclusive: false,
  addAttributes: () => ({ id: { default: '', parseHTML: (e) => e.getAttribute('data-remark') ?? '', renderHTML: (a) => ({ 'data-remark': a.id }) } }),
  parseHTML: () => [{ tag: 'span[data-remark]' }],
  renderHTML: ({ HTMLAttributes }) => ['span', HTMLAttributes, 0],
});

export const extensions: Extensions = [
  StarterKit.configure({ undoRedo: false, code: false, codeBlock: false, heading: { levels: [1, 2, 3] }, link: { openOnClick: false, defaultProtocol: 'https', protocols: ['http', 'https', 'mailto'] }, dropcursor: { color: 'var(--thread)', width: 2 } }),
  TextStyleKit.configure({ lineHeight: false }),
  TextAlign.configure({ types: ['heading', 'paragraph'] }),
  Picture, Speech, Variant, Remark,
];
export const schema = getSchema(extensions);
