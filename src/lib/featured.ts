// CLAUDE.md "Editor rules": at most 3 featured news items. x-website's news
// mosaic leads with at most three featured items (NID-CONTEXT §8.2), and the
// old CMS refused a fourth (docs/archive/payload-knowledge.md §2). Neither the
// backend nor /form knows the limit, so it lives here, by type key.

import type { components } from '@/lib/api/schema'

type ListItem = components['schemas']['CmsContentListItemDto']

export const FEATURED_LIMITS: Readonly<Record<string, number>> = { news: 3 }

/**
 * The items on the website now as featured (published, not past their expiry),
 * other than `exceptId`: the one being saved isn't counted against itself.
 */
export function liveFeatured(items: readonly ListItem[], exceptId: number, now: number): number {
  return items.filter(
    (i) =>
      i.id !== exceptId &&
      i.isFeatured &&
      i.status === 'PUBLISHED' &&
      (!i.expiryAt || Date.parse(i.expiryAt) > now),
  ).length
}

/** payload-knowledge.md §2's wording, or null when there is room. */
export function featuredLimitMessage(
  typeKey: string,
  typeName: string,
  others: number,
): string | null {
  const limit = FEATURED_LIMITS[typeKey]
  if (limit === undefined || others < limit) return null
  return `${others} ${typeName.toLowerCase()} items are already featured. Unfeature one first.`
}
