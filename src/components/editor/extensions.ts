import Bold from '@tiptap/extension-bold'
import Document from '@tiptap/extension-document'
import Italic from '@tiptap/extension-italic'
import { BulletList, ListItem, OrderedList } from '@tiptap/extension-list'
import Paragraph from '@tiptap/extension-paragraph'
import Text from '@tiptap/extension-text'
import { UndoRedo } from '@tiptap/extensions'

// x-website shows one level of list (docs/PHASE2-NOTES.md §7), so Tab
// doesn't nest a list inside another.
const FlatListItem = ListItem.extend({
  addKeyboardShortcuts() {
    return { Enter: () => this.editor.commands.splitListItem(this.name) }
  },
})

/**
 * The rich-text editor's schema: only what x-website renders (<strong>,
 * <em>, <ul>, <ol>, <li>; CLAUDE.md), so a paste can't bring in anything else
 * (TipTap drops what has no place here, links included). Bold
 * comes before italic, so bold-italic text is written <strong><em>, as the
 * stored text has it (lib/rich-text.ts).
 */
export const RICH_TEXT_EXTENSIONS = [
  Document,
  Paragraph,
  Text,
  Bold,
  Italic,
  BulletList,
  OrderedList,
  FlatListItem,
  UndoRedo,
]
