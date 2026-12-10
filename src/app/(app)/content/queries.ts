'use client'

import { useQuery } from '@tanstack/react-query'
import { cms, unwrap } from '@/lib/api/client'
import { CONTENT_ITEMS_KEY, CONTENT_TYPES_KEY } from '@/lib/api/query-keys'
import { toListQuery, type ContentListState } from '@/lib/content-list'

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
