'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { cms, unwrap } from '@/lib/api/client'
import { MEDIA_KEY, SITE_KEY } from '@/lib/api/query-keys'
import type { SaveContactDetails, SiteSetting } from '@/lib/site-settings'
import type { SaveTheme, Theme } from '@/lib/themes'

// cms-guide.md §10.2 "Site settings, themes, sitewide contacts" (site.manage).

const SETTINGS_KEY = [...SITE_KEY, 'settings'] as const
const CONTACTS_KEY = [...SITE_KEY, 'contacts'] as const
const THEMES_KEY = [...SITE_KEY, 'themes'] as const

// Settings and contacts are edited in place: a refetch behind the form would
// remount it and drop what was typed. A save puts the answer in the cache.
const editable = { staleTime: Infinity, refetchOnWindowFocus: false } as const

export function useSiteSettings() {
  return useQuery({
    queryKey: SETTINGS_KEY,
    queryFn: () => unwrap(cms.GET('/cms/site-settings')),
    ...editable,
  })
}

export function useContactDetails() {
  return useQuery({
    queryKey: CONTACTS_KEY,
    queryFn: () => unwrap(cms.GET('/cms/contact-details')),
    ...editable,
  })
}

export function useThemes() {
  return useQuery({ queryKey: THEMES_KEY, queryFn: () => unwrap(cms.GET('/cms/themes')) })
}

const inline = { meta: { inlineErrors: true } } as const

export function useSaveSetting(key: string) {
  const queryClient = useQueryClient()
  return useMutation({
    ...inline,
    mutationFn: (body: { value: SiteSetting['value']; valueHi?: string | null }) =>
      unwrap(cms.PUT('/cms/site-settings/{key}', { params: { path: { key } }, body })),
    onSuccess: (saved) =>
      queryClient.setQueryData<SiteSetting[]>(SETTINGS_KEY, (list) =>
        list?.map((s) => (s.key === saved.key ? saved : s)),
      ),
  })
}

export function useSaveContacts() {
  const queryClient = useQueryClient()
  return useMutation({
    ...inline,
    mutationFn: (body: SaveContactDetails) => unwrap(cms.PUT('/cms/contact-details', { body })),
    onSuccess: (saved) => queryClient.setQueryData(CONTACTS_KEY, saved),
  })
}

function useThemesChanged() {
  const queryClient = useQueryClient()
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: THEMES_KEY }),
      // A motif image lists the theme in its usage, and can't be deleted (§10.1 point 7).
      queryClient.invalidateQueries({ queryKey: MEDIA_KEY }),
    ])
}

/** POST without an id, PUT with one: either way the whole theme (§10.2). */
export function useSaveTheme() {
  const changed = useThemesChanged()
  return useMutation({
    ...inline,
    mutationFn: ({ id, body }: { id: number | null; body: SaveTheme }): Promise<Theme> =>
      id === null
        ? unwrap(cms.POST('/cms/themes', { body }))
        : unwrap(cms.PUT('/cms/themes/{id}', { params: { path: { id } }, body })),
    onSuccess: () => changed(),
  })
}

export function useDeleteTheme() {
  const changed = useThemesChanged()
  return useMutation({
    ...inline,
    mutationFn: (id: number) =>
      unwrap(cms.DELETE('/cms/themes/{id}', { params: { path: { id } } })),
    onSuccess: () => changed(),
  })
}
