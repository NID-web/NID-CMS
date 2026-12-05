'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMe } from '@/components/session'
import { cms, ME_QUERY_KEY, unwrap } from '@/lib/api/client'
import type { components } from '@/lib/api/schema'

type Schemas = components['schemas']

// Every users query starts with this key, so one invalidation refreshes the
// list and any open user.
export const USERS_KEY = ['cms', 'users'] as const
const ROLES_KEY = ['cms', 'roles'] as const

export function useUsers() {
  return useQuery({
    queryKey: USERS_KEY,
    queryFn: () => unwrap(cms.GET('/cms/users')),
  })
}

export function useUser(id: number) {
  return useQuery({
    queryKey: [...USERS_KEY, id],
    queryFn: () => unwrap(cms.GET('/cms/users/{id}', { params: { path: { id } } })),
  })
}

/** GET /cms/roles is open to users.manage too (cms-access-and-workflow.md §4 APIs). */
export function useRoles() {
  return useQuery({
    queryKey: ROLES_KEY,
    queryFn: () => unwrap(cms.GET('/cms/roles')),
  })
}

/** After any change: refetch, no optimistic updates (BUILD-PROMPTS.md prompt 4). */
function useInvalidateUsers() {
  const queryClient = useQueryClient()
  const me = useMe()
  return (userId?: number) =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: USERS_KEY }),
      // Roles' user counts move with every role change.
      queryClient.invalidateQueries({ queryKey: ROLES_KEY }),
      // Your own name or roles feed the top bar and the menus.
      userId === me.id && queryClient.invalidateQueries({ queryKey: ME_QUERY_KEY }),
    ])
}

// Every mutation here shows the backend's refusal next to the control that
// caused it, so no snackbar as well.
const inline = { meta: { inlineErrors: true } } as const

export function useCreateUser() {
  const invalidate = useInvalidateUsers()
  return useMutation({
    ...inline,
    mutationFn: (body: Schemas['CreateUserDto']) => unwrap(cms.POST('/cms/users', { body })),
    onSuccess: () => invalidate(),
  })
}

export function useUpdateUser(id: number) {
  const invalidate = useInvalidateUsers()
  return useMutation({
    ...inline,
    mutationFn: (body: Schemas['UpdateUserDto']) =>
      unwrap(cms.PATCH('/cms/users/{id}', { params: { path: { id } }, body })),
    onSuccess: () => invalidate(id),
  })
}

export function useSetRoles(id: number) {
  const invalidate = useInvalidateUsers()
  return useMutation({
    ...inline,
    mutationFn: (roleIds: number[]) =>
      unwrap(cms.PUT('/cms/users/{id}/roles', { params: { path: { id } }, body: { roleIds } })),
    onSuccess: () => invalidate(id),
  })
}

export function useSetActive(id: number) {
  const invalidate = useInvalidateUsers()
  return useMutation({
    ...inline,
    mutationFn: (active: boolean) =>
      unwrap(
        active
          ? cms.POST('/cms/users/{id}/activate', { params: { path: { id } } })
          : cms.POST('/cms/users/{id}/deactivate', { params: { path: { id } } }),
      ),
    onSuccess: () => invalidate(id),
  })
}

export function useCreateLink(id: number) {
  return useMutation({
    ...inline,
    mutationFn: (purpose: Schemas['CreateUserLinkDto']['purpose']) =>
      unwrap(cms.POST('/cms/users/{id}/links', { params: { path: { id } }, body: { purpose } })),
  })
}
