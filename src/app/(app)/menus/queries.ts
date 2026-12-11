'use client'

import { useQuery } from '@tanstack/react-query'
import { cms, unwrap } from '@/lib/api/client'
import { MENUS_KEY } from '@/lib/api/query-keys'

/** The menus (header, footer) with their item counts (cms-guide.md §10.2). */
export function useMenus() {
  return useQuery({
    queryKey: [...MENUS_KEY, 'list'],
    queryFn: () => unwrap(cms.GET('/cms/menus')),
  })
}

/**
 * One menu as a tree, with its revision. Never refetched behind the editor's
 * back: a new revision remounts the editor and would drop unsaved changes.
 * Another admin's save shows as 409 MENU_CHANGED on save instead (§10.2).
 */
export function useMenu(key: string) {
  return useQuery({
    queryKey: [...MENUS_KEY, 'menu', key],
    queryFn: () => unwrap(cms.GET('/cms/menus/{key}', { params: { path: { key } } })),
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  })
}
