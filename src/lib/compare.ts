// Two versions of a page side by side: the parts of a page, in the edit
// screen's order, and which of them the backend says differ. The backend
// names the parts (cms-guide.md §9.3: `changedFromNow` on a version,
// `changedParts` on a change, e.g. ["title", "fields.body", "sections"]); the
// CMS only puts each one on its row, and lists any it doesn't know as is.

import { summaryLabel, type FormDefinition } from '@/lib/content-form'

export type PartKind =
  | 'text'
  | 'date'
  | 'flag'
  | 'number'
  | 'department'
  | 'media'
  | 'field'
  | 'link'
  | 'hero'
  | 'sections'
  | 'facts'
  | 'contacts'
  | 'tags'
  | 'seo'

export interface Part {
  /** The row's own key; also the part's name in the backend's lists. */
  key: string
  label: string
  kind: PartKind
  /** The names the backend may use for this part, Hindi partners included. */
  paths: string[]
}

/** The parts of a page of this type, in the edit screen's order. */
export function pageParts(form: FormDefinition): Part[] {
  return [
    { key: 'title', label: 'Title', kind: 'text', paths: ['title', 'titleHi'] },
    {
      key: 'summary',
      label: summaryLabel(form.contentType.key),
      kind: 'text',
      paths: ['summary', 'summaryHi'],
    },
    { key: 'publishedAt', label: 'Published', kind: 'date', paths: ['publishedAt'] },
    { key: 'expiryAt', label: 'Expires', kind: 'date', paths: ['expiryAt'] },
    {
      key: 'department',
      label: 'Department',
      kind: 'department',
      paths: ['department', 'departmentId'],
    },
    { key: 'orderIndex', label: 'Order', kind: 'number', paths: ['orderIndex'] },
    { key: 'isFeatured', label: 'Featured', kind: 'flag', paths: ['isFeatured'] },
    {
      key: 'thumbnail',
      label: 'Thumbnail',
      kind: 'media',
      paths: ['thumbnail', 'thumbnailMediaId'],
    },
    ...form.fields.map((f): Part => ({
      key: `fields.${f.name}`,
      label: f.label,
      kind: 'field',
      paths: f.hindi ? [`fields.${f.name}`, `fields.${f.name}Hi`] : [`fields.${f.name}`],
    })),
    ...form.links
      .filter((l) => l.editable)
      .map((l): Part => ({
        key: `links.${l.name}`,
        label: l.label,
        kind: 'link',
        paths: [`links.${l.name}`],
      })),
    { key: 'hero', label: 'Hero', kind: 'hero', paths: ['hero'] },
    { key: 'sections', label: 'Sections', kind: 'sections', paths: ['sections'] },
    { key: 'facts', label: 'Facts', kind: 'facts', paths: ['facts'] },
    { key: 'contacts', label: 'Contacts', kind: 'contacts', paths: ['contacts'] },
    { key: 'tags', label: 'Tags', kind: 'tags', paths: ['tags', 'tagIds'] },
    { key: 'seo', label: 'SEO', kind: 'seo', paths: ['seo'] },
  ]
}

/**
 * Whether the backend's list marks this part: its own name, a path inside it
 * ("sections[2].title", "fields.body"), or a whole it belongs to ("fields"
 * marks every field, "links" every link).
 */
export function isPartChanged(part: Pick<Part, 'paths'>, changed: readonly string[]): boolean {
  return changed.some((c) => part.paths.some((p) => c === p || isInside(c, p) || isInside(p, c)))
}

const isInside = (path: string, whole: string) =>
  path.startsWith(`${whole}.`) || path.startsWith(`${whole}[`)

/** The backend's names that no row shows, listed as they are. */
export function otherChanges(parts: readonly Part[], changed: readonly string[]): string[] {
  return changed.filter((c) => !parts.some((part) => isPartChanged(part, [c])))
}

/**
 * Whether two values of a part differ, for marking which section, fact or
 * contact changed inside a list. Ids and order numbers don't count: a saved
 * page gets new ones (§7.2 rebuilds the rows), and a proposed page has none.
 */
export function differs(a: unknown, b: unknown): boolean {
  return comparable(a) !== comparable(b)
}

const IGNORED = new Set(['id', 'orderIndex', 'key'])
const comparable = (value: unknown) =>
  JSON.stringify(value ?? null, (name, v: unknown) =>
    IGNORED.has(name) ? undefined : v === undefined ? null : v,
  )
