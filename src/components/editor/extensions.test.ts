import { getSchema } from '@tiptap/core'
import { Node } from '@tiptap/pm/model'
import { describe, expect, it } from 'vitest'
import { fromRichDoc, toRichDoc, type RichDoc } from '@/lib/rich-text'
import { RICH_TEXT_EXTENSIONS } from './extensions'

// The documents lib/rich-text.ts makes must be ones the editor's own schema
// accepts and gives back unchanged, or the editor would rewrite a text the
// moment it loads it.

const schema = getSchema(RICH_TEXT_EXTENSIONS)

describe('the editor schema', () => {
  it.each([
    'Plain text.',
    'KMC offers <strong><em>Inter Library Loan</em></strong> &amp; more.'.replace('&amp;', '&'),
    'One.\n\nTwo with <em>italic</em>.',
    '<ul><li><strong>Student Exchange:</strong> a semester.</li><li>Faculty exchange</li></ul>',
    'Intro.\n\n<ul><li>One</li></ul>\n\nOutro.',
    '',
  ])('takes %j and gives it back unchanged', (html) => {
    const doc = toRichDoc(html) as RichDoc
    const node = Node.fromJSON(schema, doc)
    node.check()
    expect(fromRichDoc(node.toJSON() as RichDoc)).toBe(html)
  })

  it('offers only paragraphs, bulleted lists, bold and italic', () => {
    expect(Object.keys(schema.marks).sort()).toEqual(['bold', 'italic'])
    expect(Object.keys(schema.nodes).sort()).toEqual([
      'bulletList',
      'doc',
      'listItem',
      'paragraph',
      'text',
    ])
  })
})
