// A page's hero and sections as the editor holds them, their conversion to
// and from the backend (cms-guide.md §7.3), and the CMS's own checks on them.
// Pure functions, tested in src/lib/sections.test.ts.
//
// As in lib/content-form.ts, a page saved without changes must send back
// exactly what it loaded: every block keeps every value the GET gave it
// (an IMAGE block's text too), and only what someone edits changes.

import type { components } from '@/lib/api/schema'
import { keyed, newKey, type Keyed } from '@/lib/keys'
import { droppedTagsMessage, newDroppedTags } from '@/lib/rich-text'

type Schemas = components['schemas']
type Section = Schemas['CmsSectionDto']
type Block = Schemas['CmsSectionBlockDto']
type MediaRef = Schemas['MediaRefDto']
type ItemRef = Schemas['ContentItemRefDto']
type SaveSection = Schemas['SaveSectionDto']
type SaveBlock = Schemas['SaveBlockDto']
export type ContentTypeRef = Schemas['ContentTypeRefDto']
export type BlockType = Block['blockType']
export type ListSort = NonNullable<Schemas['SaveStructuredDto']['sort']>

/** Where a LINK block goes: one of these, never two (§7.4). */
export type LinkTarget = 'page' | 'document' | 'url'

export type BlockState = Keyed<{
  blockType: BlockType
  /** TEXT: the text (HTML). LINK: the label. */
  text: string | null
  textHi: string | null
  media: MediaRef | null
  item: ItemRef | null
  url: string | null
  /** LINK only: which of the three targets the editor shows. */
  linkTarget: LinkTarget
}>

export interface StructuredState {
  /** Null only in a new list section, until a type is chosen. */
  contentType: ContentTypeRef | null
  mode: 'CURATED' | 'DYNAMIC'
  /** CURATED. Kept while the mode is DYNAMIC, so switching back loses nothing. */
  items: ItemRef[]
  /** DYNAMIC: `isFeatured` and/or `taxonomyTermSlug`, or null. Kept like `items`. */
  filter: Record<string, unknown> | null
  sort: string | null
  resultLimit: number | null
}

export type SectionState = Keyed<{
  sectionType: 'SPECIFIC' | 'STRUCTURED'
  title: string | null
  titleHi: string | null
  isEnabled: boolean
  blocks: BlockState[]
  structured: StructuredState | null
}>

// cms-guide.md §7.4.
export const MAX_SECTIONS = 50
export const MAX_BLOCKS = 100
export const MAX_CURATED = 100
export const MAX_HERO = 20
export const MAX_RESULT_LIMIT = 200

export const BLOCK_LABEL: Record<BlockType, string> = {
  TEXT: 'Text',
  IMAGE: 'Image',
  VIDEO: 'Video',
  LINK: 'Link',
  CONTENT_REFERENCE: 'Page card',
}

/** §7.4: the website list sorts, plus `random` (frontend-api-guide.md §4). */
export const SORT_LABEL: Record<ListSort, string> = {
  'publishedAt:desc': 'Newest first',
  'publishedAt:asc': 'Oldest first',
  'title:asc': 'Title, A to Z',
  'title:desc': 'Title, Z to A',
  'orderIndex:asc': 'Order, lowest first',
  'orderIndex:desc': 'Order, highest first',
  random: 'Random, new on every visit',
}

// ---- GET → form ----------------------------------------------------------

function linkTargetOf(block: Pick<Block, 'item' | 'media'>): LinkTarget {
  if (block.item) return 'page'
  if (block.media) return 'document'
  return 'url'
}

export function toBlockState(block: Block): BlockState {
  return keyed({
    blockType: block.blockType,
    text: block.text ?? null,
    textHi: block.textHi ?? null,
    media: block.media ?? null,
    item: block.item ?? null,
    url: block.url ?? null,
    linkTarget: linkTargetOf(block),
  })
}

export function toSectionState(section: Section): SectionState {
  const s = section.structured
  return keyed({
    sectionType: section.sectionType,
    title: section.title ?? null,
    titleHi: section.titleHi ?? null,
    isEnabled: section.isEnabled,
    blocks: section.blocks.map(toBlockState),
    structured: s
      ? {
          contentType: s.contentType,
          mode: s.mode,
          items: s.items,
          filter: s.filter ?? null,
          sort: s.sort ?? null,
          resultLimit: s.resultLimit ?? null,
        }
      : null,
  })
}

/** The hero's files in display order; empty = no hero. */
export const toHeroState = (hero: Schemas['CmsHeroDto'] | null | undefined): MediaRef[] =>
  hero?.media ?? []

// ---- new rows -------------------------------------------------------------

export function newBlock(blockType: BlockType): BlockState {
  return {
    key: newKey(),
    blockType,
    text: null,
    textHi: null,
    media: null,
    item: null,
    url: null,
    linkTarget: 'url',
  }
}

export function newSection(sectionType: SectionState['sectionType']): SectionState {
  return {
    key: newKey(),
    sectionType,
    title: null,
    titleHi: null,
    isEnabled: true,
    blocks: [],
    structured:
      sectionType === 'STRUCTURED'
        ? {
            contentType: null,
            mode: 'DYNAMIC',
            items: [],
            filter: null,
            sort: 'publishedAt:desc',
            resultLimit: null,
          }
        : null,
  }
}

/** The block pointed somewhere else: the other two targets are cleared (§7.4 "exactly one"). */
export function withLinkTarget(block: BlockState, linkTarget: LinkTarget): BlockState {
  if (block.linkTarget === linkTarget) return block
  return { ...block, linkTarget, item: null, media: null, url: null }
}

/**
 * The filter with one key set, or removed when `value` is undefined. An empty
 * filter is null, as the backend gives "no filter".
 */
export function withFilter(
  filter: Record<string, unknown> | null,
  key: 'isFeatured' | 'taxonomyTermSlug',
  value: unknown,
): Record<string, unknown> | null {
  const next = { ...filter }
  if (value === undefined) delete next[key]
  else next[key] = value
  return Object.keys(next).length ? next : null
}

// ---- form → PUT -----------------------------------------------------------

/** §7.4 `hero`: the files in order, or null for none. */
export const heroBody = (hero: readonly MediaRef[]) =>
  hero.length ? { mediaIds: hero.map((m) => m.id) } : null

export function sectionBody(section: SectionState): SaveSection {
  const base = {
    sectionType: section.sectionType,
    title: section.title,
    titleHi: section.titleHi,
    isEnabled: section.isEnabled,
  }
  if (section.sectionType === 'STRUCTURED' && section.structured) {
    const s = section.structured
    return {
      ...base,
      structured: {
        // A new section without a type is stopped by checkSections first.
        contentTypeKey: s.contentType?.key ?? '',
        mode: s.mode,
        // Only the mode's own part: the other is kept in the form, not sent.
        ...(s.mode === 'CURATED'
          ? // Deleted pages are refused (lib/content-form.ts notDeleted).
            { itemIds: s.items.filter((i) => !i.deleted).map((i) => i.id) }
          : { filter: s.filter, sort: s.sort as ListSort | null }),
        resultLimit: s.resultLimit,
      },
    }
  }
  return { ...base, blocks: section.blocks.map(blockBody) }
}

function blockBody(b: BlockState): SaveBlock {
  return {
    blockType: b.blockType,
    text: b.text,
    // §11.4: only TEXT text and LINK labels have Hindi.
    ...((b.blockType === 'TEXT' || b.blockType === 'LINK') && { textHi: b.textHi }),
    mediaId: b.media?.id ?? null,
    itemId: b.item?.id ?? null,
    url: b.url,
  }
}

// ---- the CMS's own checks -------------------------------------------------
//
// The backend checks a page's structure (§7.4); these are the editor rules it
// doesn't check, carried over from the old CMS (docs/archive/payload-knowledge.md
// §2 and §3, CLAUDE.md "Editor rules"). Like the old CMS, they apply to what an
// editor changes, never to content as it was loaded: legacy pages break some
// of them, and refusing those would block every other edit on the page.

/**
 * x-website's ARROW_CHARS (content-model.ts): the site draws arrows as icons
 * in their own slot, and a screen reader reads one in a label aloud.
 */
export const ARROWS = /[→←↑↓➔➜⟶⟵»«›‹]/u

export const arrowMessage = (label: string) =>
  `"${label}" contains an arrow. Arrows are drawn by the site as icons; remove it from the label.`

export const UNTITLED_MESSAGE = 'Every section needs a title.'

/**
 * payload-knowledge.md §3: x-website reads these sections' blocks by
 * position, and falls back to its built-in copy, silently, when the count
 * differs. The list is x-website's knowledge (getPage.ts PAGE_CONFIG).
 */
export const POSITION_GUARDS: readonly { slug: string; section: string; blocks: number }[] = [
  { slug: 'campuses', section: 'About', blocks: 5 },
  { slug: 'directors-message', section: 'Message', blocks: 8 },
]

const sameTitle = (a: string | null, b: string) =>
  (a ?? '').trim().toLowerCase() === b.toLowerCase()

const isUntitled = (s: SectionState) => !s.title?.trim()

/**
 * Content types whose page shows no standfirst from the sections. A person's
 * page shows the role line (Summary) and the Bio; its first section is
 * Responsibilities, shown whole (NID-web STAGE-0-NOTES §211).
 */
const NO_STANDFIRST = new Set(['person'])

/**
 * payload-knowledge.md §3: on most pages the first TEXT block of the first
 * section is the standfirst, the text under the title. The website never
 * gets switched-off sections, so "first" counts the switched-on ones.
 */
export function standfirstKey(sections: readonly SectionState[], typeKey?: string): string | null {
  if (typeKey && NO_STANDFIRST.has(typeKey)) return null
  const first = sections.find((s) => s.isEnabled)
  if (!first || first.sectionType !== 'SPECIFIC') return null
  return first.blocks.find((b) => b.blockType === 'TEXT')?.key ?? null
}

/** A warning to show while editing, at a path like `sections[2].title`. */
export interface SectionWarning {
  path: string
  message: string
  /** Asked about before saving ("Save anyway?"), not only shown. */
  confirm: boolean
}

/**
 * What the editor shows in amber while editing, and asks about before a
 * save. `loaded` is the page's sections as loaded.
 */
export function sectionWarnings(
  sections: readonly SectionState[],
  loaded: readonly SectionState[],
  slug: string,
): SectionWarning[] {
  const warnings: SectionWarning[] = []
  // Asked before saving only when the page had none untitled: a legacy page
  // with untitled sections would otherwise ask on every save.
  const askUntitled = !loaded.some(isUntitled)
  sections.forEach((s, i) => {
    if (isUntitled(s))
      warnings.push({
        path: `sections[${i}].title`,
        message: UNTITLED_MESSAGE,
        confirm: askUntitled,
      })
  })

  const loadedLabels = new Map(
    loaded.flatMap((s) => s.blocks.map((b) => [b.key, [b.text, b.textHi]] as const)),
  )
  sections.forEach((s, i) =>
    s.blocks.forEach((b, j) => {
      if (b.blockType !== 'LINK') return
      const before = loadedLabels.get(b.key)
      for (const [field, value, was] of [
        ['text', b.text, before?.[0]],
        ['textHi', b.textHi, before?.[1]],
      ] as const) {
        // A changed label with an arrow is an error (checkSections); one
        // loaded that way is only pointed out.
        if (value && ARROWS.test(value) && value === was)
          warnings.push({
            path: `sections[${i}].blocks[${j}].${field}`,
            message: arrowMessage(value),
            confirm: false,
          })
      }
    }),
  )

  for (const guard of POSITION_GUARDS) {
    if (guard.slug !== slug) continue
    const before = loaded.find((s) => sameTitle(s.title, guard.section))
    const index = sections.findIndex((s) => sameTitle(s.title, guard.section))
    const now = index >= 0 ? sections[index] : null
    const changed = (before?.blocks.length ?? null) !== (now?.blocks.length ?? null)
    if (!now) {
      warnings.push({
        path: 'sections',
        message: `The website reads the ${guard.section} section of this page by position. Without a section titled "${guard.section}", it shows its built-in copy instead.`,
        confirm: changed,
      })
    } else if (now.blocks.length !== guard.blocks) {
      warnings.push({
        path: `sections[${index}].blocks`,
        message: `The website reads this section’s ${guard.blocks} blocks by position. With ${now.blocks.length}, it shows its built-in copy instead, without a word.`,
        confirm: changed,
      })
    }
  }
  return warnings
}

const URL_OR_MAILTO = /^(https?:\/\/\S+|mailto:\S+)$/

/**
 * The structure checks the backend makes too (§7.4), so the editor hears
 * before sending, plus the arrow rule, which it doesn't make. Messages start
 * with the path they belong to, like the backend's 400.
 */
export function checkSections(
  sections: readonly SectionState[],
  loaded: readonly SectionState[],
): string[] {
  const messages: string[] = []
  if (sections.length > MAX_SECTIONS)
    messages.push(`sections: at most ${MAX_SECTIONS} sections (this page has ${sections.length})`)
  const loadedLabels = new Map(
    loaded.flatMap((s) => s.blocks.map((b) => [b.key, [b.text, b.textHi]] as const)),
  )
  sections.forEach((s, i) => {
    const at = `sections[${i}]`
    if (s.sectionType === 'STRUCTURED') {
      const st = s.structured
      if (!st) return
      if (!st.contentType) messages.push(`${at}.structured.contentTypeKey: choose a content type`)
      if (st.mode === 'CURATED') {
        if (st.items.length === 0) messages.push(`${at}.structured.itemIds: pick at least one page`)
        if (st.items.length > MAX_CURATED)
          messages.push(`${at}.structured.itemIds: at most ${MAX_CURATED} pages`)
        if (st.resultLimit !== null && st.resultLimit < 1)
          messages.push(`${at}.structured.resultLimit must be 1 or more`)
      } else if (
        st.resultLimit !== null &&
        (st.resultLimit < 1 || st.resultLimit > MAX_RESULT_LIMIT)
      ) {
        messages.push(`${at}.structured.resultLimit must be between 1 and ${MAX_RESULT_LIMIT}`)
      }
      return
    }
    if (s.blocks.length === 0) messages.push(`${at}.blocks: add at least one block`)
    if (s.blocks.length > MAX_BLOCKS)
      messages.push(
        `${at}.blocks: at most ${MAX_BLOCKS} blocks (this section has ${s.blocks.length})`,
      )
    s.blocks.forEach((b, j) => {
      const bp = `${at}.blocks[${j}]`
      const before = loadedLabels.get(b.key)
      switch (b.blockType) {
        case 'TEXT':
          if (!b.text?.trim()) messages.push(`${bp}.text is required`)
          // Only the HTML box (RichTextEditor's fallback) can write these.
          for (const [field, value, was] of [
            ['text', b.text, before?.[0]],
            ['textHi', b.textHi, before?.[1]],
          ] as const) {
            const tags = newDroppedTags(value, was ?? null)
            if (tags.length) messages.push(`${bp}.${field} ${droppedTagsMessage(tags)}`)
          }
          break
        case 'IMAGE':
          if (!b.media) messages.push(`${bp}.mediaId: choose an image`)
          break
        case 'VIDEO':
          if (!b.media) messages.push(`${bp}.mediaId: choose a video`)
          break
        case 'CONTENT_REFERENCE':
          if (!b.item) messages.push(`${bp}.itemId: choose a page`)
          break
        case 'LINK': {
          if (!b.text?.trim()) messages.push(`${bp}.text is required`)
          else if (ARROWS.test(b.text) && b.text !== before?.[0])
            messages.push(`${bp}.text ${arrowMessage(b.text)}`)
          if (b.textHi && ARROWS.test(b.textHi) && b.textHi !== before?.[1])
            messages.push(`${bp}.textHi ${arrowMessage(b.textHi)}`)
          if (b.linkTarget === 'page' && !b.item) messages.push(`${bp}.itemId: choose a page`)
          if (b.linkTarget === 'document' && !b.media)
            messages.push(`${bp}.mediaId: choose a document`)
          if (b.linkTarget === 'url') {
            if (!b.url?.trim()) messages.push(`${bp}.url: enter an address`)
            else if (!URL_OR_MAILTO.test(b.url))
              messages.push(`${bp}.url must start with https://, http:// or mailto:`)
          }
          break
        }
      }
    })
  })
  return messages
}

/** The paths the sections editor has a place for (lib/save-errors.ts shownPaths). */
export function sectionPaths(sections: readonly SectionState[]): string[] {
  const paths = ['hero', 'sections']
  sections.forEach((s, i) => {
    const at = `sections[${i}]`
    paths.push(at, `${at}.title`, `${at}.titleHi`, `${at}.blocks`)
    if (s.structured) {
      for (const key of ['contentTypeKey', 'itemIds', 'filter', 'sort', 'resultLimit'])
        paths.push(`${at}.structured.${key}`)
      paths.push(`${at}.structured`)
    }
    s.blocks.forEach((_, j) => {
      const bp = `${at}.blocks[${j}]`
      paths.push(bp, `${bp}.text`, `${bp}.textHi`, `${bp}.mediaId`, `${bp}.itemId`, `${bp}.url`)
    })
  })
  return paths
}
