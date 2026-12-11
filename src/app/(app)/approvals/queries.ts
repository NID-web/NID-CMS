'use client'

import { useQuery, useQueryClient } from '@tanstack/react-query'
import { cms, unwrap } from '@/lib/api/client'
import {
  APPROVAL_SETTING_KEY,
  APPROVALS_KEY,
  CONTENT_ITEMS_KEY,
  CONTENT_TYPES_KEY,
} from '@/lib/api/query-keys'

const MINUTE = 60_000

/**
 * cms-access-and-workflow.md §5.5: the menu badges (to approve; my unseen
 * results). Asked again when the window gets focus and every minute, since a
 * change can be sent or decided by someone else at any time.
 */
export function useApprovalCounts() {
  return useQuery({
    queryKey: [...APPROVALS_KEY, 'counts'],
    queryFn: () => unwrap(cms.GET('/cms/approvals/counts')),
    refetchInterval: MINUTE,
    refetchOnWindowFocus: true,
    staleTime: 0,
  })
}

export type ApprovalView = 'to-approve' | 'mine'

/** §9.3: one page of "To approve" or "My changes". Opening "mine" marks results seen. */
export function useApprovalList(view: ApprovalView, page: number, enabled = true) {
  return useQuery({
    queryKey: [...APPROVALS_KEY, 'list', view, page],
    queryFn: () =>
      unwrap(cms.GET('/cms/approvals', { params: { query: { view, page, limit: PAGE_SIZE } } })),
    enabled,
    refetchOnWindowFocus: true,
    placeholderData: (previous, previousQuery) =>
      previousQuery?.queryKey[3] === view ? previous : undefined,
  })
}

export const PAGE_SIZE = 20

/**
 * §9.3: one change with the live and proposed pages. `version` is the
 * change's `updatedAt` when known, so the sender's edit screen asks again
 * after each update of the change.
 */
export function useApprovalChange(id: number | null, version?: string) {
  return useQuery({
    queryKey: [...APPROVALS_KEY, 'change', id, version],
    queryFn: () =>
      unwrap(cms.GET('/cms/approvals/{id}', { params: { path: { id: id as number } } })),
    enabled: id !== null,
    // The edit screen holds the proposal in its form; a refetch behind it
    // would only reset the form.
    refetchOnWindowFocus: false,
  })
}

/** §9.3: the approval switch. */
export function useApprovalSetting() {
  return useQuery({
    queryKey: APPROVAL_SETTING_KEY,
    queryFn: () => unwrap(cms.GET('/cms/settings/approval')),
  })
}

/** §9.3: the kept versions of a page (the last 5), newest first. */
export function useVersions(itemId: number, enabled: boolean) {
  return useQuery({
    queryKey: [...CONTENT_ITEMS_KEY, 'versions', itemId],
    queryFn: () =>
      unwrap(cms.GET('/cms/content-items/{id}/versions', { params: { path: { id: itemId } } })),
    enabled,
    staleTime: 0,
  })
}

/** §9.3: one version in full, with the parts that differ from the page now. */
export function useVersion(itemId: number, number: number | null) {
  return useQuery({
    queryKey: [...CONTENT_ITEMS_KEY, 'versions', itemId, number],
    queryFn: () =>
      unwrap(
        cms.GET('/cms/content-items/{id}/versions/{number}', {
          params: { path: { id: itemId, number: number as number } },
        }),
      ),
    enabled: number !== null,
    staleTime: 0,
  })
}

/**
 * After a change is sent, updated, approved, rejected or withdrawn: the
 * page (its banner, its `can` and its content), the lists and counts of
 * changes, and the content lists, whose rows may now be different.
 */
export function useAfterChange() {
  const queryClient = useQueryClient()
  return async (itemId?: number) => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: APPROVALS_KEY }),
      itemId !== undefined &&
        queryClient.invalidateQueries({ queryKey: [...CONTENT_ITEMS_KEY, 'item', itemId] }),
      itemId !== undefined &&
        queryClient.invalidateQueries({ queryKey: [...CONTENT_ITEMS_KEY, 'versions', itemId] }),
      queryClient.invalidateQueries({ queryKey: [...CONTENT_ITEMS_KEY, 'list'] }),
      queryClient.invalidateQueries({ queryKey: CONTENT_TYPES_KEY, exact: true }),
    ])
  }
}
