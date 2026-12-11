'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { cms, unwrap } from '@/lib/api/client'
import { TAG_GROUPS_KEY, TAGS_KEY } from '@/lib/api/query-keys'
import type { components } from '@/lib/api/schema'
import type { TagGroup } from '@/lib/tags'

type Schemas = components['schemas']

// cms-guide.md §10.2 "Tags" (taxonomies.manage).

const GROUPS_KEY = [...TAG_GROUPS_KEY, 'list'] as const

export function useManagedTagGroups() {
  return useQuery({ queryKey: GROUPS_KEY, queryFn: () => unwrap(cms.GET('/cms/tag-groups')) })
}

/** Pages that have the tag and pages whose dynamic lists filter by it; always fresh. */
export function useTagUsage(id: number | null) {
  return useQuery({
    queryKey: [...TAG_GROUPS_KEY, 'usage', id],
    queryFn: () => unwrap(cms.GET('/cms/tags/{id}/usage', { params: { path: { id: id! } } })),
    enabled: id !== null,
    staleTime: 0,
    gcTime: 0,
  })
}

function useTagsChanged() {
  const queryClient = useQueryClient()
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: TAG_GROUPS_KEY }),
      // The page form's tag picker (GET /cms/tags).
      queryClient.invalidateQueries({ queryKey: TAGS_KEY }),
    ])
}

const inline = { meta: { inlineErrors: true } } as const

export function useCreateGroup() {
  const changed = useTagsChanged()
  return useMutation({
    ...inline,
    mutationFn: (body: Schemas['CreateTagGroupDto']) =>
      unwrap(cms.POST('/cms/tag-groups', { body })),
    onSuccess: () => changed(),
  })
}

export function useRenameGroup() {
  const changed = useTagsChanged()
  return useMutation({
    ...inline,
    mutationFn: ({ id, body }: { id: number; body: Schemas['RenameDto'] }) =>
      unwrap(cms.PATCH('/cms/tag-groups/{id}', { params: { path: { id } }, body })),
    onSuccess: () => changed(),
  })
}

export function useDeleteGroup() {
  const changed = useTagsChanged()
  return useMutation({
    ...inline,
    mutationFn: (id: number) =>
      unwrap(cms.DELETE('/cms/tag-groups/{id}', { params: { path: { id } } })),
    onSuccess: () => changed(),
  })
}

export function useCreateTag() {
  const changed = useTagsChanged()
  return useMutation({
    ...inline,
    mutationFn: ({ groupId, body }: { groupId: number; body: Schemas['CreateTagDto'] }) =>
      unwrap(cms.POST('/cms/tag-groups/{id}/tags', { params: { path: { id: groupId } }, body })),
    onSuccess: () => changed(),
  })
}

export function useRenameTag() {
  const changed = useTagsChanged()
  return useMutation({
    ...inline,
    mutationFn: ({ id, body }: { id: number; body: Schemas['RenameDto'] }) =>
      unwrap(cms.PATCH('/cms/tags/{id}', { params: { path: { id } }, body })),
    onSuccess: () => changed(),
  })
}

export function useDeleteTag() {
  const changed = useTagsChanged()
  return useMutation({
    ...inline,
    mutationFn: (id: number) => unwrap(cms.DELETE('/cms/tags/{id}', { params: { path: { id } } })),
    onSuccess: () => changed(),
  })
}

/** PUT /order. The new order shows at once and goes back if the backend refuses it. */
export function useReorderTags(groupId: number) {
  const queryClient = useQueryClient()
  const changed = useTagsChanged()
  return useMutation({
    mutationFn: (tagIds: number[]) =>
      unwrap(
        cms.PUT('/cms/tag-groups/{id}/order', {
          params: { path: { id: groupId } },
          body: { tagIds },
        }),
      ),
    onMutate: (tagIds) =>
      queryClient.setQueryData<TagGroup[]>(GROUPS_KEY, (groups) =>
        groups?.map((g) =>
          g.id === groupId
            ? { ...g, tags: tagIds.flatMap((id) => g.tags.filter((t) => t.id === id)) }
            : g,
        ),
      ),
    onSettled: () => changed(),
  })
}
