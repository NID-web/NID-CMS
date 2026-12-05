// A TEXT block's words: stored as Lexical (the editor's format), sent as the
// inline HTML x-website reads. Both directions are written here, not left to
// Lexical's general HTML converters, because the site reads a narrow format
// and a round trip must give back exactly what went in:
//
//   - inline <strong> and <em> only. x-website's richText (format.ts) keeps
//     those two and strips every other tag (links, underline, lists, headings),
//     so the editor offers only bold and italic (payload.config.ts).
//   - no <p> wrapper: every one of the legacy CMS's 610 TEXT blocks is a single
//     run of inline text (27 Nov 2026). Paragraphs, when an editor writes more
//     than one, are separated by a blank line, which the site splits on.
//   - a line break inside a paragraph is "\n", as in the legacy data.
//   - text is sent raw except < and >: the legacy data has no entities, and
//     the site decodes and escapes it itself.

const BOLD = 1
const ITALIC = 2

type TextNode = { type: 'text'; text: string; format: number; detail: 0; mode: 'normal'; style: ''; version: 1 }
type LineBreakNode = { type: 'linebreak'; version: 1 }
type ParagraphNode = {
  type: 'paragraph'
  children: Array<TextNode | LineBreakNode>
  direction: 'ltr'
  format: ''
  indent: 0
  textFormat: 0
  textStyle: ''
  version: 1
}
export type InlineState = {
  root: { type: 'root'; children: ParagraphNode[]; direction: 'ltr'; format: ''; indent: 0; version: 1 }
}

const text = (t: string, format: number): TextNode => ({ type: 'text', text: t, format, detail: 0, mode: 'normal', style: '', version: 1 })
const paragraph = (children: ParagraphNode['children']): ParagraphNode => ({
  type: 'paragraph',
  children,
  direction: 'ltr',
  format: '',
  indent: 0,
  textFormat: 0,
  textStyle: '',
  version: 1,
})

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", nbsp: ' ' }
const decode = (s: string) => s.replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (_, e: string) => ENTITIES[e])

/** Inline HTML (legacy TEXT) → Lexical. Tags other than strong/b and em/i
 *  keep their text and lose the tag; `dropped` names them for the importer. */
export function inlineHTMLToLexical(html: string): { state: InlineState; dropped: string[] } {
  const dropped = new Set<string>()
  const paragraphs = html.split(/\n[^\S\n]*\n\s*|<\/p\s*>\s*<p\b[^>]*>|(?:<br\s*\/?>\s*){2,}/i)
  const out: ParagraphNode[] = []
  for (const para of paragraphs) {
    const children: ParagraphNode['children'] = []
    let format = 0
    let last = 0
    const push = (raw: string) => {
      raw.split('\n').forEach((line, i) => {
        if (i > 0) children.push({ type: 'linebreak', version: 1 })
        if (line) children.push(text(decode(line), format))
      })
    }
    for (const m of para.matchAll(/<(\/?)([a-z][a-z0-9]*)\b[^>]*>/gi)) {
      push(para.slice(last, m.index))
      last = m.index! + m[0].length
      const name = m[2].toLowerCase()
      const bit = name === 'strong' || name === 'b' ? BOLD : name === 'em' || name === 'i' ? ITALIC : 0
      if (bit) format = m[1] ? format & ~bit : format | bit
      else if (name === 'br') children.push({ type: 'linebreak', version: 1 })
      else if (name !== 'p') dropped.add(name)
    }
    push(para.slice(last))
    if (children.length) out.push(paragraph(children))
  }
  return {
    state: { root: { type: 'root', children: out, direction: 'ltr', format: '', indent: 0, version: 1 } },
    dropped: [...dropped],
  }
}

const escape = (s: string) => s.replace(/</g, '&lt;').replace(/>/g, '&gt;')

/** Lexical → the inline HTML x-website reads, or null when there are no words. */
export function lexicalToInlineHTML(state: unknown): string | null {
  const root = (state as { root?: { children?: unknown[] } } | null)?.root
  if (!root?.children) return null
  const paragraphs = root.children.map((p) => {
    let html = ''
    for (const node of ((p as { children?: unknown[] }).children ?? []) as Array<Record<string, unknown>>) {
      if (node.type === 'linebreak') html += '\n'
      else if (node.type === 'text' && typeof node.text === 'string') {
        const f = typeof node.format === 'number' ? node.format : 0
        let t = escape(node.text)
        if (f & ITALIC) t = `<em>${t}</em>`
        if (f & BOLD) t = `<strong>${t}</strong>`
        html += t
      } else if (Array.isArray(node.children)) {
        // A node from an older editor setup (a link, say): keep its words.
        html += lexicalToInlineHTML({ root: { children: [node] } }) ?? ''
      }
    }
    return html
  })
  const joined = paragraphs.filter((p) => p !== '').join('\n\n')
  return joined === '' ? null : joined
}
