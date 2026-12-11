// The item editor's state, and the one conversion between it and the backend:
// GET /cms/content-items/{id} → the form, and the form → the PUT body
// (cms-guide.md §7.3 "From GET to PUT"). Pure functions, so every rule here is
// tested on real pages (src/lib/content-form.test.ts).
//
// The rule that matters most (§7, and the backend checked it on all 515
// pages): loading a page and saving it without changes sends back exactly
// what was loaded. So the form keeps every value as the backend gave it (an
// ISO date stays that string until someone picks another date; "" stays "",
// null stays null) and the conversion only renames and turns objects into ids.

import type { components } from '@/lib/api/schema'

type Schemas = components['schemas']
export type Item = Schemas['CmsContentItemDto']
export type FormDefinition = Schemas['ContentFormDto']
export type FieldDefinition = Schemas['FieldDefinitionDto']
export type LinkDefinition = Schemas['LinkDefinitionDto']
export type SaveBody = Schemas['SaveCmsContentItemDto']
export type ItemRef = Schemas['ContentItemRefDto']
export type MediaRef = Schemas['MediaRefDto']
export type Tag = Schemas['CmsTagDto']
export type Seo = Schemas['CmsSeoDto']

// Swagger types `links` as a free-form object (docs/PHASE2-NOTES.md §4.2), so
// these row shapes are cms-guide.md §6 "links per type" and §11.3, as the GET
// returns them: a person with a role, a position with dates, an event schedule.
interface PersonRow {
  person: ItemRef
  roleLabel: string | null
  roleLabelHi?: string | null
}
interface PositionRow {
  positionId?: number
  title: string
  titleHi?: string | null
  startDate: string | null
  endDate: string | null
}
interface ScheduleRow {
  id?: number
  campus: ItemRef | null
  venue: string | null
  startDate: string | null
  endDate: string | null
}

/** Rows of a list carry a key of the form's own, never a backend id (§7.2). */
export type Keyed<T> = T & { key: string }

export type PersonLink = Keyed<{
  person: ItemRef
  roleLabel: string | null
  roleLabelHi: string | null
}>
export type PositionLink = Keyed<{
  title: string
  titleHi: string | null
  startDate: string | null
  endDate: string | null
}>
export type ScheduleLink = Keyed<{
  campus: ItemRef | null
  venue: string | null
  startDate: string | null
  endDate: string | null
}>

/** One editable link, by the kind /form gives it (cms-guide.md §7.5). */
export type LinkValue =
  | { kind: 'item'; item: ItemRef | null }
  | { kind: 'items'; items: ItemRef[] }
  | { kind: 'people'; rows: PersonLink[] }
  | { kind: 'positions'; rows: PositionLink[] }
  | { kind: 'schedules'; rows: ScheduleLink[] }
  | { kind: 'media'; media: MediaRef | null }

export type FactRow = Keyed<{
  label: string
  value: string
  labelHi: string | null
  valueHi: string | null
}>
export type ContactRow = Keyed<{
  label: string
  type: 'EMAIL' | 'PHONE'
  value: string
  personName: string | null
  labelHi: string | null
  personNameHi: string | null
}>

export interface SeoState {
  metaTitle: string | null
  metaDescription: string | null
  keywords: string | null
  canonicalUrl: string | null
  ogTitle: string | null
  ogDescription: string | null
  ogImage: MediaRef | null
  isIndexed: boolean
  isFollowed: boolean
  metaTitleHi: string | null
  metaDescriptionHi: string | null
  keywordsHi: string | null
  ogTitleHi: string | null
  ogDescriptionHi: string | null
}

export interface EditorState {
  title: string
  titleHi: string | null
  summary: string | null
  summaryHi: string | null
  publishedAt: string | null
  expiryAt: string | null
  isFeatured: boolean
  orderIndex: number | null
  departmentId: number | null
  thumbnail: MediaRef | null
  /** /form's fields (plus their `…Hi` partners), or null as loaded. */
  fields: Record<string, unknown> | null
  /** The editable links only, by name. */
  links: Record<string, LinkValue>
  facts: FactRow[]
  contacts: ContactRow[]
  tags: Tag[]
  seo: SeoState | null
  // Edited in prompt 10; until then sent back exactly as loaded.
  hero: Item['hero']
  sections: Item['sections']
}

let lastKey = 0
/** A key for a new row, unique in this browser tab. */
export const newKey = () => `k${++lastKey}`

const keyed = <T extends object>(row: T): Keyed<T> => ({ ...row, key: newKey() })

/** The page as the form holds it. */
export function toEditorState(item: Item, form: FormDefinition): EditorState {
  return {
    title: item.title,
    titleHi: item.titleHi ?? null,
    summary: item.summary ?? null,
    summaryHi: item.summaryHi ?? null,
    publishedAt: item.publishedAt ?? null,
    expiryAt: item.expiryAt ?? null,
    isFeatured: item.isFeatured,
    orderIndex: item.orderIndex ?? null,
    departmentId: item.department?.id ?? null,
    thumbnail: item.thumbnail ?? null,
    fields: toFields(item.fields ?? null, form),
    links: toLinks(item.links, form),
    facts: item.facts.map((f) =>
      keyed({
        label: f.label,
        value: f.value,
        labelHi: f.labelHi ?? null,
        valueHi: f.valueHi ?? null,
      }),
    ),
    contacts: item.contacts.map((c) =>
      keyed({
        label: c.label,
        type: c.type,
        value: c.value,
        personName: c.personName ?? null,
        labelHi: c.labelHi ?? null,
        personNameHi: c.personNameHi ?? null,
      }),
    ),
    tags: item.tags,
    seo: item.seo ? toSeoState(item.seo) : null,
    hero: item.hero ?? null,
    sections: item.sections,
  }
}

/** The names `fields` holds for this type: each field, then its Hindi partner. */
export function fieldNames(form: FormDefinition): string[] {
  return form.fields.flatMap((f) => (f.hindi ? [f.name, `${f.name}Hi`] : [f.name]))
}

function toFields(fields: Record<string, unknown> | null, form: FormDefinition) {
  // §7.4: null is kept for an item with no row of its own fields yet; the
  // form fills one in only when someone types in a field (emptyFields).
  if (fields === null || !form.hasFields) return null
  return Object.fromEntries(fieldNames(form).map((name) => [name, fields[name] ?? null]))
}

/** A fields object with every field empty, for an item that had none. */
export function emptyFields(form: FormDefinition): Record<string, unknown> {
  return Object.fromEntries(fieldNames(form).map((name) => [name, null]))
}

function toLinks(links: Item['links'], form: FormDefinition): Record<string, LinkValue> {
  const out: Record<string, LinkValue> = {}
  for (const def of form.links) {
    if (!def.editable) continue
    const raw = links[def.name]
    switch (def.kind) {
      case 'item':
        out[def.name] = { kind: 'item', item: (raw as ItemRef | null | undefined) ?? null }
        break
      case 'items':
        out[def.name] = { kind: 'items', items: (raw as ItemRef[] | undefined) ?? [] }
        break
      case 'people':
        out[def.name] = {
          kind: 'people',
          rows: ((raw as PersonRow[] | undefined) ?? []).map((r) =>
            keyed({
              person: r.person,
              roleLabel: r.roleLabel ?? null,
              roleLabelHi: r.roleLabelHi ?? null,
            }),
          ),
        }
        break
      case 'positions':
        out[def.name] = {
          kind: 'positions',
          rows: ((raw as PositionRow[] | undefined) ?? []).map((r) =>
            keyed({
              title: r.title,
              titleHi: r.titleHi ?? null,
              startDate: r.startDate ?? null,
              endDate: r.endDate ?? null,
            }),
          ),
        }
        break
      case 'schedules':
        out[def.name] = {
          kind: 'schedules',
          rows: ((raw as ScheduleRow[] | undefined) ?? []).map((r) =>
            keyed({
              campus: r.campus ?? null,
              venue: r.venue ?? null,
              startDate: r.startDate ?? null,
              endDate: r.endDate ?? null,
            }),
          ),
        }
        break
      case 'media':
        out[def.name] = { kind: 'media', media: (raw as MediaRef | null | undefined) ?? null }
        break
    }
  }
  return out
}

function toSeoState(seo: Seo): SeoState {
  return {
    metaTitle: seo.metaTitle ?? null,
    metaDescription: seo.metaDescription ?? null,
    keywords: seo.keywords ?? null,
    canonicalUrl: seo.canonicalUrl ?? null,
    ogTitle: seo.ogTitle ?? null,
    ogDescription: seo.ogDescription ?? null,
    ogImage: seo.ogImage ?? null,
    isIndexed: seo.isIndexed,
    isFollowed: seo.isFollowed,
    metaTitleHi: seo.metaTitleHi ?? null,
    metaDescriptionHi: seo.metaDescriptionHi ?? null,
    keywordsHi: seo.keywordsHi ?? null,
    ogTitleHi: seo.ogTitleHi ?? null,
    ogDescriptionHi: seo.ogDescriptionHi ?? null,
  }
}

/** SEO for a page that had none: empty, indexed and followed. */
export function emptySeo(): SeoState {
  return toSeoState({ isIndexed: true, isFollowed: true })
}

/**
 * The PUT body (§7.3): every part, objects as ids, the editable links only,
 * no ids or orderIndex inside lists. `departmentId` must be set: the screen
 * checks that first (checkEditorState).
 */
export function toSaveBody(state: EditorState, form: FormDefinition, loaded: Item): SaveBody {
  return {
    expectedUpdatedAt: loaded.updatedAt,
    title: state.title,
    titleHi: state.titleHi,
    summary: state.summary,
    summaryHi: state.summaryHi,
    publishedAt: state.publishedAt,
    expiryAt: state.expiryAt,
    isFeatured: state.isFeatured,
    orderIndex: state.orderIndex,
    departmentId: state.departmentId as number,
    thumbnailMediaId: state.thumbnail?.id ?? null,
    // Files only: how a slider moves is the website's (backend 1de1b77 drops
    // rotationIntervalMs and answers 400 to it; the GET's `mode` is read-only).
    hero: state.hero ? { mediaIds: state.hero.media.map((m) => m.id) } : null,
    fields: form.hasFields ? state.fields : null,
    links: Object.fromEntries(
      Object.entries(state.links).map(([name, link]) => [name, linkBody(link)]),
    ),
    sections: state.sections.map(sectionBody),
    facts: state.facts.map(({ label, value, labelHi, valueHi }) => ({
      label,
      value,
      labelHi,
      valueHi,
    })),
    contacts: state.contacts.map(({ label, type, value, personName, labelHi, personNameHi }) => ({
      label,
      type,
      value,
      personName,
      labelHi,
      personNameHi,
    })),
    tagIds: state.tags.map((t) => t.id),
    seo: state.seo ? seoBody(state.seo) : null,
  }
}

function linkBody(link: LinkValue): unknown {
  switch (link.kind) {
    case 'item':
      return link.item?.id ?? null
    case 'items':
      return link.items.map((i) => i.id)
    case 'people':
      return link.rows.map((r) => ({
        personId: r.person.id,
        roleLabel: r.roleLabel,
        roleLabelHi: r.roleLabelHi,
      }))
    case 'positions':
      return link.rows.map((r) => ({
        title: r.title,
        titleHi: r.titleHi,
        startDate: r.startDate,
        endDate: r.endDate,
      }))
    case 'schedules':
      return link.rows.map((r) => ({
        campusId: r.campus?.id ?? null,
        venue: r.venue,
        startDate: r.startDate,
        endDate: r.endDate,
      }))
    case 'media':
      return link.media?.id ?? null
  }
}

type Section = Item['sections'][number]
type SaveSection = SaveBody['sections'][number]

function sectionBody(section: Section): SaveSection {
  const base = {
    sectionType: section.sectionType,
    title: section.title ?? null,
    titleHi: section.titleHi ?? null,
    isEnabled: section.isEnabled,
  }
  if (section.sectionType === 'STRUCTURED' && section.structured) {
    const s = section.structured
    return {
      ...base,
      structured: {
        contentTypeKey: s.contentType.key,
        mode: s.mode,
        ...(s.mode === 'CURATED'
          ? { itemIds: s.items.map((i) => i.id) }
          : { filter: s.filter ?? null, sort: (s.sort ?? null) as SaveStructuredSort }),
        resultLimit: s.resultLimit ?? null,
      },
    }
  }
  return {
    ...base,
    blocks: section.blocks.map((b) => ({
      blockType: b.blockType,
      text: b.text ?? null,
      // §11.4: only TEXT text and LINK labels have Hindi.
      ...((b.blockType === 'TEXT' || b.blockType === 'LINK') && { textHi: b.textHi ?? null }),
      mediaId: b.media?.id ?? null,
      itemId: b.item?.id ?? null,
      url: b.url ?? null,
    })),
  }
}

// The GET gives `sort` as a string; the PUT takes one of the list sorts.
type SaveStructuredSort = NonNullable<SaveSection['structured']>['sort']

function seoBody(seo: SeoState): NonNullable<SaveBody['seo']> {
  const { ogImage, ...rest } = seo
  return { ...rest, ogImageMediaId: ogImage?.id ?? null }
}

/**
 * Whether the form differs from the page as loaded: the Save button's switch.
 * Row keys are the form's own and don't count.
 */
export function isChanged(state: EditorState, initial: EditorState): boolean {
  return withoutKeys(state) !== withoutKeys(initial)
}

const withoutKeys = (state: EditorState) =>
  JSON.stringify(state, (name, value: unknown) => (name === 'key' ? undefined : value))
