// The text format of TEXT blocks and long-text fields, between the backend's
// HTML string and the editor's document (TipTap's JSON).
//
// What the stored text looks like (read from every page on the local backend,
// docs/PHASE2-NOTES.md §7): no <p> wrapper, paragraphs split by a blank line,
// <strong> and <em> inline, a list as <ul><li>…</li></ul>, "&" written raw and
// only "<" and ">" escaped (the backend's cleanRichText turns its sanitiser's
// "&amp;" back into "&"). cms-guide.md §7.4 allows more (<p> <br> <a>), but
// x-website keeps <strong>, <em>, <ul>, <ol> and <li> and drops the rest
// (links included), so the editor offers exactly those: bold, italic,
// bulleted and numbered lists.
//
// The rule that matters most: text the editor didn't change is sent back as
// it was loaded. The editor never rewrites a text on load; and a text this
// format can't write back character for character (an <a>, a <p>, a <br>)
// isn't put in the rich editor at all (`toRichDoc` returns null), so an edit
// to one word can never rewrite the rest of it.

export interface RichMark {
  type: 'bold' | 'italic'
}
export interface RichText {
  type: 'text'
  text: string
  marks?: RichMark[]
}
export interface RichParagraph {
  type: 'paragraph'
  content?: RichText[]
}
export interface RichListItem {
  type: 'listItem'
  content: RichParagraph[]
}
export interface RichList {
  type: 'bulletList' | 'orderedList'
  content: RichListItem[]
}
export interface RichDoc {
  type: 'doc'
  content: (RichParagraph | RichList)[]
}

const LIST_TAG: Record<RichList['type'], string> = { bulletList: 'ul', orderedList: 'ol' }

const TAG_OF: Record<RichMark['type'], string> = { bold: 'strong', italic: 'em' }
// Marks open in this order, so bold-italic text is written
// <strong><em>…</em></strong>, as the stored text has it.
const MARK_ORDER: RichMark['type'][] = ['bold', 'italic']

const PARAGRAPH_BREAK = '\n\n'

const escapeText = (text: string) => text.replace(/</g, '&lt;').replace(/>/g, '&gt;')
const decodeText = (text: string) => text.replace(/&lt;/g, '<').replace(/&gt;/g, '>')

/** The editor's document as the stored string. An empty document is "". */
export function fromRichDoc(doc: RichDoc): string {
  const blocks = doc.content
    .map((block) => (block.type === 'paragraph' ? inline(block) : list(block)))
    // An empty paragraph (an Enter left behind) isn't a paragraph on the site.
    .filter((html) => html.trim() !== '')
  return blocks.join(PARAGRAPH_BREAK)
}

// A numbered list's `start` (TipTap sets one when "3. " starts a list) isn't
// written: x-website numbers every list from 1.
function list(block: RichList): string {
  const tag = LIST_TAG[block.type]
  const items = block.content.map((item) => `<li>${item.content.map(inline).join(' ')}</li>`)
  return `<${tag}>${items.join('')}</${tag}>`
}

function inline(paragraph: RichParagraph): string {
  let out = ''
  let open: RichMark['type'][] = []
  for (const node of paragraph.content ?? []) {
    const wanted = MARK_ORDER.filter((type) => node.marks?.some((m) => m.type === type))
    // Close down to the longest prefix still wanted, then open the rest.
    let keep = 0
    while (keep < open.length && keep < wanted.length && open[keep] === wanted[keep]) keep++
    for (let i = open.length - 1; i >= keep; i--) out += `</${TAG_OF[open[i]]}>`
    for (let i = keep; i < wanted.length; i++) out += `<${TAG_OF[wanted[i]]}>`
    open = wanted
    out += escapeText(node.text)
  }
  for (let i = open.length - 1; i >= 0; i--) out += `</${TAG_OF[open[i]]}>`
  return out
}

/**
 * The stored string as an editor document, or null when the editor can't
 * show it faithfully: a tag it doesn't offer, or a way of writing that
 * `fromRichDoc` wouldn't give back exactly. Null text is an empty document.
 */
export function toRichDoc(html: string | null): RichDoc | null {
  const text = html ?? ''
  const doc = parse(text)
  if (doc && fromRichDoc(doc) === text) return doc
  // Spacing the website doesn't show (tidySpacing) is no reason to open a text
  // as HTML: four bios had two blank lines between paragraphs or tabs at the
  // end (24 Dec 2026), and opened as code with an empty "()" for a reason.
  // The editor still sends nothing back until the text is edited; an edit
  // writes the spacing tidied, which the site draws the same.
  const tidy = tidySpacing(text)
  if (tidy === text) return null
  const tidied = parse(tidy)
  return tidied && fromRichDoc(tidied) === tidy ? tidied : null
}

/**
 * The text with the spacing x-website gives it: a blank line around every list
 * (Outreach Programmes has headings that run straight into one), one blank
 * line between paragraphs (spaces or tabs on them too), and no blank space at
 * the start and the end.
 * x-website's richParagraphs makes each list a block of its own, drops empty
 * paragraphs and collapses and trims whitespace (NID-web
 * src/lib/content/format.ts). A nested list comes apart here and doesn't parse,
 * so it still opens as HTML.
 */
export function tidySpacing(html: string): string {
  return html
    .replace(/\s*(<(?:ul|ol)>)/g, `${PARAGRAPH_BREAK}$1`)
    .replace(/(<\/(?:ul|ol)>)\s*/g, `$1${PARAGRAPH_BREAK}`)
    .replace(/\n[ \t]*\n(?:[ \t]*\n)+/g, PARAGRAPH_BREAK)
    .trim()
}

const TOKEN = /<(\/?)(strong|em|ul|li)>|<[^>]*>|[^<]+/g

function parse(html: string): RichDoc | null {
  const content: RichDoc['content'] = []
  for (const chunk of html.split(PARAGRAPH_BREAK)) {
    if (chunk.startsWith('<ul>') || chunk.startsWith('<ol>')) {
      const list = parseList(chunk)
      if (!list) return null
      content.push(list)
    } else {
      const paragraph = parseInline(chunk)
      if (!paragraph) return null
      content.push(paragraph)
    }
  }
  return { type: 'doc', content: content.length ? content : [{ type: 'paragraph' }] }
}

function parseList(chunk: string): RichList | null {
  const match = /^<(ul|ol)>((?:<li>.*?<\/li>)+)<\/\1>$/s.exec(chunk)
  if (!match) return null
  const items: RichListItem[] = []
  for (const [, body] of match[2].matchAll(/<li>(.*?)<\/li>/gs)) {
    const paragraph = parseInline(body)
    if (!paragraph) return null
    items.push({ type: 'listItem', content: [paragraph] })
  }
  return { type: match[1] === 'ol' ? 'orderedList' : 'bulletList', content: items }
}

function parseInline(chunk: string): RichParagraph | null {
  const content: RichText[] = []
  const open = new Set<RichMark['type']>()
  for (const [token, closing, tag] of chunk.matchAll(TOKEN)) {
    if (tag === 'strong' || tag === 'em') {
      const mark = tag === 'strong' ? 'bold' : 'italic'
      if (closing) open.delete(mark)
      else open.add(mark)
    } else if (token.startsWith('<')) {
      // Any other tag (<a>, <p>, <br>, a list inside a paragraph…).
      return null
    } else {
      const marks = MARK_ORDER.filter((type) => open.has(type)).map((type) => ({ type }))
      content.push(
        marks.length
          ? { type: 'text', text: decodeText(token), marks }
          : { type: 'text', text: decodeText(token) },
      )
    }
  }
  return content.length ? { type: 'paragraph', content } : { type: 'paragraph' }
}

/**
 * The tags x-website renders in a rich text; it drops every other one, links
 * included (CLAUDE.md, docs/PHASE2-NOTES.md §7). The rich editor can only
 * write these; the HTML box a text falls back to can write anything.
 */
export const SITE_TAGS: readonly string[] = ['strong', 'em', 'ul', 'ol', 'li']

/**
 * Tags in `html` that the website drops and that `before` (the text as
 * loaded) didn't already use: a legacy text keeps its own, as the arrow rule
 * spares labels loaded with an arrow.
 */
export function newDroppedTags(html: string | null, before: string | null): string[] {
  const had = new Set(tagsIn(before ?? ''))
  return tagsIn(html ?? '').filter((t) => !SITE_TAGS.includes(t) && !had.has(t))
}

/** Follows a path, like the backend's 400 messages. */
export const droppedTagsMessage = (tags: readonly string[]) =>
  `uses ${tags.map((t) => `<${t}>`).join(' ')}, which the website doesn’t show: it keeps only bold, italic and lists. Remove ${tags.length === 1 ? 'it' : 'them'}.`

/** The tags a stored text uses, for saying why it opens as HTML. */
export function tagsIn(html: string): string[] {
  return [...new Set([...html.matchAll(/<\/?([a-z][a-z0-9]*)\b/gi)].map((m) => m[1].toLowerCase()))]
}
