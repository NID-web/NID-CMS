// Managing tags (cms-guide.md §3.3, §10.1 points 4–5, §10.2 "Tags").

import type { components } from '@/lib/api/schema'

type Schemas = components['schemas']
export type TagGroup = Schemas['CmsManagedTagGroupDto']
export type ManagedTag = Schemas['CmsManagedTagDto']
export type TagUsage = Schemas['TagUsageDto']

// §10.2: "lowercase letters, numbers and hyphens" (the backend's SLUG_PATTERN).
export const TAG_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
// CreateTagGroupDto: "Lowercase letters and digits separated by underscores."
export const GROUP_KEY = /^[a-z0-9]+(?:_[a-z0-9]+)*$/

function words(name: string): string[] {
  return name
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
}

/** §10.2: "The slug is suggested from the name". "Pride of NID" → "pride-of-nid". */
export const suggestSlug = (name: string) => words(name).join('-').slice(0, 200).replace(/-+$/, '')

/** A group's key from its name: "Person Recognition" → "person_recognition". */
export const suggestKey = (name: string) => words(name).join('_').slice(0, 50).replace(/_+$/, '')

/** Whether the usage list holds anything: then the tag can't be deleted (§10.1 point 5). */
export const isUsed = (usage: TagUsage) => usage.pages.length > 0 || usage.lists.length > 0

/** The usage the backend sends with a 409 on delete, if it did. */
export function usageFrom(body: unknown): TagUsage | null {
  const usage = body && typeof body === 'object' ? (body as { usage?: unknown }).usage : null
  if (!usage || typeof usage !== 'object') return null
  const u = usage as Partial<TagUsage>
  return Array.isArray(u.pages) && Array.isArray(u.lists) ? (u as TagUsage) : null
}

/** The group's tag ids with one moved, for PUT /order. */
export function reorderedIds(tags: readonly ManagedTag[], from: number, to: number): number[] {
  const ids = tags.map((t) => t.id)
  const [id] = ids.splice(from, 1)
  ids.splice(to, 0, id)
  return ids
}
