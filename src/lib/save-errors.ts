// What the item editor shows when a save is refused, or before it is sent.
// cms-guide.md §7.4: a 400 is a list of messages that say where, such as
// "sections[2].blocks[0].mediaId must be an image" or "fields.body is
// required"; the form puts each under its field and lists the rest on top.

import { formatDateTime } from '@/lib/dates'
import { fieldNames, type EditorState, type FormDefinition } from '@/lib/content-form'
import { droppedTagsMessage, newDroppedTags } from '@/lib/rich-text'
import { checkSections, sectionPaths } from '@/lib/sections'

/** Messages by path ("title", "fields.body", "facts[0].label"), and the ones with no field. */
export interface SaveErrors {
  byPath: Record<string, string[]>
  general: string[]
}

export const NO_ERRORS: SaveErrors = { byPath: {}, general: [] }

// The parts of the PUT body (SaveCmsContentItemDto). A message is put under a
// field only when it starts with one of these, so "Unknown content type…"
// isn't taken for a path.
const PARTS = new Set([
  'title',
  'titleHi',
  'summary',
  'summaryHi',
  'publishedAt',
  'expiryAt',
  'isFeatured',
  'orderIndex',
  'departmentId',
  'thumbnailMediaId',
  'hero',
  'fields',
  'links',
  'sections',
  'facts',
  'contacts',
  'tagIds',
  'seo',
])

// The backend's own checks write "facts[0].label"; NestJS's validation pipe
// writes "facts.0.label". Both end at a space or a colon.
const PATH = /^([A-Za-z]+(?:\[\d+\]|\.\d+|\.[A-Za-z]+)*)(?=[\s:]|$)/

/** "facts.0.label" → "facts[0].label"; null when the message names no part. */
export function messagePath(message: string): string | null {
  const match = PATH.exec(message)
  if (!match) return null
  const path = match[1].replace(/\.(\d+)/g, '[$1]')
  return PARTS.has(path.split(/[.[]/)[0]) ? path : null
}

/**
 * The messages, each under the first of `shown` its path falls in (a field
 * shows its own path and everything inside it: "links.people" takes
 * "links.people[1].personId"). The rest are general.
 */
export function placeErrors(messages: string[], shown: readonly string[]): SaveErrors {
  const byPath: Record<string, string[]> = {}
  const general: string[] = []
  for (const message of messages) {
    const path = messagePath(message)
    const owner = path ? closest(path, shown) : null
    if (owner) (byPath[owner] ??= []).push(message)
    else general.push(message)
  }
  return { byPath, general }
}

function closest(path: string, shown: readonly string[]): string | null {
  let best: string | null = null
  for (const candidate of shown) {
    const inside =
      path === candidate || path.startsWith(`${candidate}.`) || path.startsWith(`${candidate}[`)
    if (inside && (!best || candidate.length > best.length)) best = candidate
  }
  return best
}

/** The paths the screen has a place for, from what it shows of this page. */
export function shownPaths(state: EditorState, form: FormDefinition): string[] {
  // Each Hindi box shows its own path too (`titleHi`, `facts[0].labelHi`…),
  // so the backend's message on a Hindi text lands under it (cms-guide.md §11.3).
  const paths = [
    'title',
    'titleHi',
    'summary',
    'summaryHi',
    'publishedAt',
    'expiryAt',
    'isFeatured',
    'orderIndex',
    'departmentId',
    'thumbnailMediaId',
    'tagIds',
    'seo',
    ...fieldNames(form).map((name) => `fields.${name}`),
    ...Object.keys(state.links).map((name) => `links.${name}`),
    ...sectionPaths(state.sections),
  ]
  for (const [name, link] of Object.entries(state.links)) {
    if (link.kind === 'people') {
      link.rows.forEach((_, i) =>
        paths.push(`links.${name}[${i}]`, `links.${name}[${i}].roleLabelHi`),
      )
    }
    if (link.kind === 'positions') {
      link.rows.forEach((_, i) =>
        paths.push(
          `links.${name}[${i}]`,
          `links.${name}[${i}].title`,
          `links.${name}[${i}].titleHi`,
          `links.${name}[${i}].endDate`,
        ),
      )
    }
    if (link.kind === 'schedules') {
      link.rows.forEach((_, i) =>
        paths.push(
          `links.${name}[${i}].campusId`,
          `links.${name}[${i}].startDate`,
          `links.${name}[${i}].endDate`,
        ),
      )
    }
  }
  state.facts.forEach((_, i) =>
    paths.push(
      `facts[${i}].label`,
      `facts[${i}].value`,
      `facts[${i}].labelHi`,
      `facts[${i}].valueHi`,
      `facts[${i}]`,
    ),
  )
  state.contacts.forEach((_, i) =>
    paths.push(
      `contacts[${i}].label`,
      `contacts[${i}].value`,
      `contacts[${i}].personName`,
      `contacts[${i}].labelHi`,
      `contacts[${i}].personNameHi`,
      `contacts[${i}]`,
    ),
  )
  if (state.seo) {
    for (const key of [
      'metaTitle',
      'metaDescription',
      'keywords',
      'canonicalUrl',
      'ogTitle',
      'ogDescription',
      'ogImageMediaId',
      'metaTitleHi',
      'metaDescriptionHi',
      'keywordsHi',
      'ogTitleHi',
      'ogDescriptionHi',
    ]) {
      paths.push(`seo.${key}`)
    }
  }
  return paths
}

/** The messages in a 400 body ({ message: string | string[] }). */
export function badRequestMessages(body: unknown): string[] {
  const message =
    body && typeof body === 'object' ? (body as { message?: unknown }).message : undefined
  if (Array.isArray(message)) return message.filter((m): m is string => typeof m === 'string')
  return typeof message === 'string' ? [message] : []
}

/**
 * §7.2: 409 CONTENT_CHANGED says who saved and when. The CMS's wording is
 * the doc's: "This page was changed by X at Y. Reload to see their changes."
 * Null for any other 409 (CHANGE_PENDING has its own: changePendingMessage).
 */
export function contentChangedMessage(body: unknown): string | null {
  if (!body || typeof body !== 'object') return null
  const b = body as { reason?: unknown; updatedAt?: unknown; updatedBy?: { name?: unknown } | null }
  if (b.reason !== 'CONTENT_CHANGED') return null
  const who = typeof b.updatedBy?.name === 'string' ? b.updatedBy.name : 'someone else'
  const when = typeof b.updatedAt === 'string' ? ` at ${formatDateTime(b.updatedAt)}` : ''
  return `This page was changed by ${who}${when}. Reload to see their changes.`
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const URL_PATTERN = /^https?:\/\/\S+$/
const COLOUR = /^#[0-9A-Fa-f]{6}$/

/**
 * The checks worth making before sending, so the editor hears at once
 * (§7.4). The backend checks all of them again, and more.
 */
export function checkEditorState(
  state: EditorState,
  form: FormDefinition,
  /**
   * The page as loaded: the arrow and dropped-tag rules spare labels and
   * texts loaded that way.
   */
  loaded: Pick<EditorState, 'fields' | 'sections'> = { fields: null, sections: [] },
  allPaths = shownPaths(state, form),
): SaveErrors {
  const messages: string[] = []
  if (!state.title.trim()) messages.push('title is required')
  if (state.departmentId === null) messages.push('departmentId: choose a department')
  if (state.publishedAt && state.expiryAt && state.expiryAt <= state.publishedAt) {
    messages.push('expiryAt must be after the published date')
  }
  for (const def of form.fields) {
    const value = state.fields?.[def.name]
    const empty = value === null || value === undefined || value === ''
    if (def.required && empty && state.fields !== null)
      messages.push(`fields.${def.name} is required`)
    if (empty || typeof value !== 'string') continue
    if (def.kind === 'email' && !EMAIL.test(value))
      messages.push(`fields.${def.name} must be an email address`)
    if (def.kind === 'url' && !URL_PATTERN.test(value))
      messages.push(`fields.${def.name} must start with http:// or https://`)
    if (def.kind === 'colour' && !COLOUR.test(value))
      messages.push(`fields.${def.name} must be a colour like #1A2B3C`)
  }
  // Long texts the rich editor can't show open as HTML, where any tag can be
  // typed; x-website drops all but its own (CLAUDE.md).
  for (const def of form.fields) {
    if (def.kind !== 'longText') continue
    for (const name of def.hindi ? [def.name, `${def.name}Hi`] : [def.name]) {
      const value = state.fields?.[name]
      const was = loaded.fields?.[name]
      const tags = newDroppedTags(
        typeof value === 'string' ? value : null,
        typeof was === 'string' ? was : null,
      )
      if (tags.length) messages.push(`fields.${name} ${droppedTagsMessage(tags)}`)
    }
  }
  for (const def of form.links) {
    const link = state.links[def.name]
    if (!link) continue
    if (def.required && link.kind === 'item' && !link.item)
      messages.push(`links.${def.name} is required`)
    if (link.kind === 'positions') {
      link.rows.forEach((r, i) => {
        if (!r.title.trim()) messages.push(`links.${def.name}[${i}].title is required`)
      })
    }
    if (link.kind === 'schedules') {
      link.rows.forEach((r, i) => {
        if (!r.campus) messages.push(`links.${def.name}[${i}].campusId: choose a campus`)
        if (!r.startDate) messages.push(`links.${def.name}[${i}].startDate is required`)
        if (r.startDate && r.endDate && r.endDate < r.startDate) {
          messages.push(`links.${def.name}[${i}].endDate must not be before startDate`)
        }
      })
    }
  }
  state.facts.forEach((f, i) => {
    if (!f.label.trim()) messages.push(`facts[${i}].label is required`)
    if (!f.value.trim()) messages.push(`facts[${i}].value is required`)
  })
  state.contacts.forEach((c, i) => {
    if (!c.label.trim()) messages.push(`contacts[${i}].label is required`)
    if (!c.value.trim()) messages.push(`contacts[${i}].value is required`)
    else if (c.type === 'EMAIL' && !EMAIL.test(c.value))
      messages.push(`contacts[${i}].value must be an email address`)
  })
  if (state.seo?.canonicalUrl && !URL_PATTERN.test(state.seo.canonicalUrl)) {
    messages.push('seo.canonicalUrl must start with http:// or https://')
  }
  messages.push(...checkSections(state.sections, loaded.sections))
  return placeErrors(messages, allPaths)
}

/** Whether there is anything to show. */
export const hasErrors = (errors: SaveErrors) =>
  errors.general.length > 0 || Object.keys(errors.byPath).length > 0

/** A message as shown under its own field: without the path it starts with. */
export function fieldMessage(message: string): string {
  const path = PATH.exec(message)?.[1]
  const rest = (path ? message.slice(path.length) : message).replace(/^[\s:]+/, '')
  if (!rest) return message
  if (/^is required\b/.test(rest)) return `Required${rest.slice('is required'.length)}`
  return rest[0].toUpperCase() + rest.slice(1)
}
