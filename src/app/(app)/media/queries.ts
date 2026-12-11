'use client'

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { cms, unwrap } from '@/lib/api/client'
import { MEDIA_KEY } from '@/lib/api/query-keys'
import type { MediaDetail, MediaFields, MediaListQuery } from '@/lib/media'

// media-storage-implementation.md §7. Browsing needs only a CMS login;
// editing needs media.upload, deleting media.delete.

/** One page of the library, newest first. */
export function useMediaList(query: MediaListQuery, options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: [...MEDIA_KEY, 'list', query],
    queryFn: () => unwrap(cms.GET('/cms/media', { params: { query } })),
    // The grid keeps the old page while the next loads, so it doesn't jump.
    placeholderData: keepPreviousData,
    enabled: options.enabled ?? true,
  })
}

/** One file with `usages` and `themes`: where it's used. */
export function useMedia(id: string | null) {
  return useQuery({
    queryKey: [...MEDIA_KEY, 'detail', id],
    queryFn: () => unwrap(cms.GET('/cms/media/{id}', { params: { path: { id: id! } } })),
    enabled: id !== null,
  })
}

export function useInvalidateMedia() {
  const queryClient = useQueryClient()
  return () => queryClient.invalidateQueries({ queryKey: MEDIA_KEY })
}

const inline = { meta: { inlineErrors: true } } as const

/** PATCH: only the fields that changed; an empty string clears one (§7). */
export function useUpdateMedia(id: string) {
  const invalidate = useInvalidateMedia()
  const queryClient = useQueryClient()
  return useMutation({
    ...inline,
    mutationFn: (body: Partial<MediaFields> & { focalX?: number; focalY?: number }) =>
      unwrap(cms.PATCH('/cms/media/{id}', { params: { path: { id } }, body })),
    onSuccess: (saved) => {
      // The detail keeps its usages; only the file's own details changed.
      queryClient.setQueryData<MediaDetail>([...MEDIA_KEY, 'detail', id], (old) =>
        old ? { ...old, ...saved } : old,
      )
      return invalidate()
    },
  })
}

/** Soft delete; 409 with `usages` and `themes` while anything uses the file (§7). */
export function useDeleteMedia() {
  const queryClient = useQueryClient()
  return useMutation({
    ...inline,
    mutationFn: (id: string) => unwrap(cms.DELETE('/cms/media/{id}', { params: { path: { id } } })),
    onSuccess: (_, id) => {
      // Marked stale but not refetched: the open panel would get a 404 and
      // unmount the dialog before its own onSuccess could close the panel.
      // Coming back to the file later asks again and gets "not found".
      void queryClient.invalidateQueries({
        queryKey: [...MEDIA_KEY, 'detail', id],
        refetchType: 'none',
      })
      return queryClient.invalidateQueries({ queryKey: [...MEDIA_KEY, 'list'] })
    },
  })
}
