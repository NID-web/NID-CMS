'use client'

import { useQuery } from '@tanstack/react-query'
import { cms, unwrap } from '@/lib/api/client'
import { CONTENT_ITEMS_KEY, CONTENT_TYPES_KEY, TAGS_KEY } from '@/lib/api/query-keys'
import { toListQuery, type ContentListState } from '@/lib/content-list'
import { FEATURED_LIMITS, featuredLimitMessage, liveFeatured } from '@/lib/featured'

/**
 * cms-guide.md §6: the types this user can work on, in the backend's order,
 * with their item counts and `can`. Loaded once per session (the cache is
 * cleared at logout); the changes that move the counts invalidate it.
 */
export function useContentTypes() {
  return useQuery({
    queryKey: CONTENT_TYPES_KEY,
    queryFn: () => unwrap(cms.GET('/cms/content-types')),
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  })
}

/** One page of a type's items (§6), or of its Deleted list (§8.1). */
export function useContentItems(type: string, state: ContentListState) {
  const query = toListQuery(type, state)
  return useQuery({
    queryKey: [...CONTENT_ITEMS_KEY, 'list', query],
    queryFn: () => unwrap(cms.GET('/cms/content-items', { params: { query } })),
    // The old page stays on screen while the next one loads, so the table
    // doesn't jump on every keystroke or page change; but never another
    // type's rows, or the live list's under the Deleted tab.
    placeholderData: (previous, previousQuery) => {
      const before = previousQuery?.queryKey[3] as typeof query | undefined
      return before?.type === query.type && before.deleted === query.deleted ? previous : undefined
    },
  })
}

/** One page as the edit screen shows it (§6). */
export function useContentItem(id: number) {
  return useQuery({
    queryKey: [...CONTENT_ITEMS_KEY, 'item', id],
    queryFn: () => unwrap(cms.GET('/cms/content-items/{id}', { params: { path: { id } } })),
    // The editor holds its own copy while editing; a refetch behind it would
    // only move expectedUpdatedAt under the editor's feet.
    refetchOnWindowFocus: false,
  })
}

/** The edit form of one type (§7.1): its fields and links. Fixed per backend version. */
export function useContentForm(type: string) {
  return useQuery({
    queryKey: [...CONTENT_TYPES_KEY, 'form', type],
    queryFn: () =>
      unwrap(cms.GET('/cms/content-types/{key}/form', { params: { path: { key: type } } })),
    staleTime: Infinity,
  })
}

/** Tag groups with their tags, for the tag picker (§7.1). */
export function useTagGroups() {
  return useQuery({
    queryKey: TAGS_KEY,
    queryFn: () => unwrap(cms.GET('/cms/tags')),
    staleTime: 5 * 60_000,
  })
}

/** Titles of one type for a link picker (§7.1, permissions rule 3: any CMS login). */
export function useContentPicker(type: string | undefined, search: string, enabled: boolean) {
  return useQuery({
    queryKey: ['cms', 'content-picker', type, search],
    queryFn: () =>
      unwrap(
        cms.GET('/cms/content-picker', {
          params: { query: { type: type as string, search: search || undefined, limit: 20 } },
        }),
      ),
    enabled: enabled && !!type,
    staleTime: 30_000,
    placeholderData: (previous) => previous,
  })
}

/**
 * §8.1: a free slug made from the title, for a new page. Kept for a minute:
 * the slug is checked again on create, and a taken one comes back as a 400.
 */
export function useSlugSuggestion(title: string) {
  const trimmed = title.trim()
  return useQuery({
    queryKey: ['cms', 'slug-suggestion', trimmed],
    queryFn: () =>
      unwrap(cms.GET('/cms/slug-suggestion', { params: { query: { title: trimmed } } })),
    enabled: trimmed !== '',
    staleTime: 60_000,
    placeholderData: (previous) => previous,
  })
}

/** §8.1, §8.4: where the page is used (menus, pages linking to it), for the delete step. */
export function useContentUsage(id: number, enabled: boolean) {
  return useQuery({
    queryKey: [...CONTENT_ITEMS_KEY, 'usage', id],
    queryFn: () => unwrap(cms.GET('/cms/content-items/{id}/usage', { params: { path: { id } } })),
    enabled,
    // Asked afresh each time the dialog opens: someone may have linked it since.
    staleTime: 0,
    gcTime: 0,
  })
}

/**
 * The featured-items limit (lib/featured.ts) for a page about to be live and
 * featured: the refusal, or null. It counts the items this user can see, so
 * the backend should check it too (docs/SPEC-CHECK.md, Phase 2).
 */
export async function featuredRefusal(
  item: { id: number; contentType: { key: string } },
  typeName: string,
): Promise<string | null> {
  const type = item.contentType.key
  const limit = FEATURED_LIMITS[type]
  if (limit === undefined) return null
  const list = await unwrap(
    cms.GET('/cms/content-items', {
      params: { query: { type, isFeatured: true, status: 'PUBLISHED', limit: 100 } },
    }),
  )
  return featuredLimitMessage(type, typeName, liveFeatured(list.items, item.id, Date.now()))
}
