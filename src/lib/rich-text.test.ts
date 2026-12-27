import { describe, expect, it } from 'vitest'
import { fixture, FIXTURES } from '@/test/fixtures/content'
import { fromRichDoc, tagsIn, toRichDoc, type RichDoc } from './rich-text'

// The stored format (lib/rich-text.ts, docs/PHASE2-NOTES.md §7).

/** Every TEXT block and long-text field in the fixtures, English and Hindi. */
function realTexts(): { where: string; html: string }[] {
  const out: { where: string; html: string }[] = []
  for (const name of FIXTURES) {
    const { item, form } = fixture(name)
    item.sections.forEach((s, i) =>
      s.blocks.forEach((b, j) => {
        if (b.blockType !== 'TEXT') return
        if (b.text) out.push({ where: `${name} sections[${i}].blocks[${j}]`, html: b.text })
        if (b.textHi)
          out.push({ where: `${name} sections[${i}].blocks[${j}] Hindi`, html: b.textHi })
      }),
    )
    for (const def of form.fields.filter((f) => f.kind === 'longText')) {
      for (const key of [def.name, `${def.name}Hi`]) {
        const value = item.fields?.[key]
        if (typeof value === 'string') out.push({ where: `${name} fields.${key}`, html: value })
      }
    }
  }
  return out
}

describe('real texts', () => {
  const texts = realTexts()

  it('cover paragraphs, lists, bold, italic and Hindi', () => {
    const all = texts.map((t) => t.html).join(' ')
    for (const tag of ['strong', 'em', 'ul', 'li']) expect(tagsIn(all)).toContain(tag)
    expect(all).toContain('\n\n')
    expect(texts.some((t) => t.where.endsWith('Hindi'))).toBe(true)
  })

  it.each(texts.map((t) => [t.where, t.html]))(
    '%s: the editor writes it back exactly',
    (_, html) => {
      const doc = toRichDoc(html)
      expect(doc).not.toBeNull()
      expect(fromRichDoc(doc as RichDoc)).toBe(html)
    },
  )
})

describe('fromRichDoc', () => {
  const p = (...content: RichDoc['content']) => ({ type: 'doc', content }) as RichDoc

  it('splits paragraphs with a blank line, no <p>', () => {
    expect(
      fromRichDoc(
        p(
          { type: 'paragraph', content: [{ type: 'text', text: 'One.' }] },
          { type: 'paragraph', content: [{ type: 'text', text: 'Two.' }] },
        ),
      ),
    ).toBe('One.\n\nTwo.')
  })

  it('writes bold-italic as <strong><em>, as the stored text has it', () => {
    const doc = p({
      type: 'paragraph',
      content: [
        { type: 'text', text: 'Inter Library Loan', marks: [{ type: 'italic' }, { type: 'bold' }] },
        { type: 'text', text: ' and ' },
        { type: 'text', text: 'more', marks: [{ type: 'bold' }] },
        { type: 'text', text: ' text', marks: [{ type: 'bold' }, { type: 'italic' }] },
      ],
    })
    expect(fromRichDoc(doc)).toBe(
      '<strong><em>Inter Library Loan</em></strong> and <strong>more<em> text</em></strong>',
    )
  })

  it('writes a bulleted list as <ul><li>, each item inline', () => {
    const doc = p({
      type: 'bulletList',
      content: [
        {
          type: 'listItem',
          content: [
            {
              type: 'paragraph',
              content: [
                { type: 'text', text: 'A', marks: [{ type: 'bold' }] },
                { type: 'text', text: ': one' },
              ],
            },
          ],
        },
        {
          type: 'listItem',
          content: [{ type: 'paragraph', content: [{ type: 'text', text: 'B' }] }],
        },
      ],
    })
    expect(fromRichDoc(doc)).toBe('<ul><li><strong>A</strong>: one</li><li>B</li></ul>')
  })

  it('writes a numbered list as <ol><li>, without a start number', () => {
    const doc = p({
      type: 'orderedList',
      content: [
        {
          type: 'listItem',
          content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Apply' }] }],
        },
        {
          type: 'listItem',
          content: [
            {
              type: 'paragraph',
              content: [{ type: 'text', text: 'Pay the fee', marks: [{ type: 'bold' }] }],
            },
          ],
        },
      ],
    })
    expect(fromRichDoc(doc)).toBe('<ol><li>Apply</li><li><strong>Pay the fee</strong></li></ol>')
  })

  it('escapes < and > but leaves & as typed (the backend keeps it raw)', () => {
    const doc = p({ type: 'paragraph', content: [{ type: 'text', text: 'R&D <3 > 2' }] })
    expect(fromRichDoc(doc)).toBe('R&D &lt;3 &gt; 2')
  })

  it('drops empty paragraphs, and an empty document is ""', () => {
    expect(
      fromRichDoc(
        p(
          { type: 'paragraph' },
          { type: 'paragraph', content: [{ type: 'text', text: 'Text' }] },
          { type: 'paragraph' },
        ),
      ),
    ).toBe('Text')
    expect(fromRichDoc(p({ type: 'paragraph' }))).toBe('')
  })
})

describe('toRichDoc', () => {
  it('reads null and "" as an empty document', () => {
    expect(fromRichDoc(toRichDoc(null) as RichDoc)).toBe('')
    expect(fromRichDoc(toRichDoc('') as RichDoc)).toBe('')
  })

  it('reads both kinds of list, between paragraphs', () => {
    const html =
      'Steps:\n\n<ol><li>Apply</li><li>Pay</li></ol>\n\nAlso:\n\n<ul><li>Bring ID</li></ul>'
    const doc = toRichDoc(html) as RichDoc
    expect(doc.content.map((b) => b.type)).toEqual([
      'paragraph',
      'orderedList',
      'paragraph',
      'bulletList',
    ])
    expect(fromRichDoc(doc)).toBe(html)
  })

  it('keeps a single newline inside a paragraph as it is', () => {
    expect(fromRichDoc(toRichDoc('Line one\nline two') as RichDoc)).toBe('Line one\nline two')
  })

  it.each([
    ['a link', 'See <a href="https://nid.edu">nid.edu</a>'],
    ['a <p>', '<p>One</p><p>Two</p>'],
    ['a <br>', 'One<br>Two'],
    ['a numbered list that starts at 3', '<ol start="3"><li>Three</li></ol>'],
    ['a list nested in another', '<ul><li>One<ul><li>Two</li></ul></li></ul>'],
    ['a list inside bold text', '<strong>Intro<ul><li>One</li></ul></strong>'],
    ['marks it would write another way', '<em>One</em><em> </em>two'],
    ['<b>, which it would write as <strong>', '<b>One</b>'],
  ])('refuses text with %s, which it couldn’t write back exactly', (_, html) => {
    expect(toRichDoc(html)).toBeNull()
  })

  it.each([
    ['two blank lines between paragraphs', 'One\n\n\n\nTwo', 'One\n\nTwo'],
    ['tabs and blank lines at the end', 'One\n\nTwo\t\t\t\n\n', 'One\n\nTwo'],
    [
      'a heading that runs into a list',
      '<strong>1) R & D</strong><ul><li>One</li><li>Two</li></ul>',
      '<strong>1) R & D</strong>\n\n<ul><li>One</li><li>Two</li></ul>',
    ],
    [
      'text on both sides of a list',
      'Intro\n<ol><li>One</li></ol>After',
      'Intro\n\n<ol><li>One</li></ol>\n\nAfter',
    ],
  ])('opens text with %s, the spacing tidied', (_, html, tidy) => {
    const doc = toRichDoc(html)
    expect(doc).not.toBeNull()
    expect(fromRichDoc(doc as RichDoc)).toBe(tidy)
  })

  it('still refuses a tag it doesn’t offer when the spacing is off too', () => {
    expect(toRichDoc('One\n\n\n\n<a href="x">Two</a>')).toBeNull()
  })

  it('an edit to one word leaves the rest of the text as it was', () => {
    const html =
      'KMC offers <strong><em>Inter Library Loan</em></strong> & more.\n\n<ul><li>Books</li><li>Journals</li></ul>'
    const doc = toRichDoc(html) as RichDoc
    const paragraph = doc.content[0]
    if (paragraph.type !== 'paragraph' || !paragraph.content)
      throw new Error('expected a paragraph')
    paragraph.content[0] = { ...paragraph.content[0], text: 'KMC provides ' }
    expect(fromRichDoc(doc)).toBe(html.replace('KMC offers ', 'KMC provides '))
  })
})
