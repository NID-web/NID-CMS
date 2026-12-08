'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { cms, ME_QUERY_KEY, unwrap } from '@/lib/api/client'
import { LANGUAGES_KEY, PERMISSIONS_KEY, ROLES_KEY, USERS_KEY } from '@/lib/api/query-keys'
import type { components } from '@/lib/api/schema'

type Schemas = components['schemas']

/** GET /cms/roles is open to users.manage too (cms-access-and-workflow.md §4 APIs). */
export function useRoles() {
  return useQuery({
    queryKey: ROLES_KEY,
    queryFn: () => unwrap(cms.GET('/cms/roles')),
  })
}

export function useRole(id: number) {
  return useQuery({
    queryKey: [...ROLES_KEY, id],
    queryFn: () => unwrap(cms.GET('/cms/roles/{id}', { params: { path: { id } } })),
  })
}

/** Needs roles.manage (§4 APIs); `enabled` keeps others from asking. Fixed in code, so cached. */
export function usePermissions(enabled: boolean) {
  return useQuery({
    queryKey: PERMISSIONS_KEY,
    queryFn: () => unwrap(cms.GET('/cms/permissions')),
    enabled,
    staleTime: Infinity,
  })
}

/** Any logged-in user (§4 APIs). Only the role form needs it so far. */
export function useLanguages() {
  return useQuery({
    queryKey: LANGUAGES_KEY,
    queryFn: () => unwrap(cms.GET('/cms/languages')),
  })
}

/** After any change: refetch, no optimistic updates (as for users, BUILD-PROMPTS.md prompt 4). */
function useInvalidateRoles() {
  const queryClient = useQueryClient()
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ROLES_KEY }),
      // Users are listed with their roles' names.
      queryClient.invalidateQueries({ queryKey: USERS_KEY }),
      // §4: role changes apply immediately, and a Super Admin may hold another role too.
      queryClient.invalidateQueries({ queryKey: ME_QUERY_KEY }),
    ])
}

// The form shows the backend's refusal itself, so no snackbar as well.
const inline = { meta: { inlineErrors: true } } as const

export function useCreateRole() {
  const invalidate = useInvalidateRoles()
  return useMutation({
    ...inline,
    mutationFn: (body: Schemas['CreateRoleDto']) => unwrap(cms.POST('/cms/roles', { body })),
    onSuccess: () => invalidate(),
  })
}

export function useUpdateRole(id: number) {
  const invalidate = useInvalidateRoles()
  return useMutation({
    ...inline,
    mutationFn: (body: Schemas['UpdateRoleDto']) =>
      unwrap(cms.PATCH('/cms/roles/{id}', { params: { path: { id } }, body })),
    onSuccess: () => invalidate(),
  })
}

export function useDeleteRole() {
  const queryClient = useQueryClient()
  const invalidate = useInvalidateRoles()
  return useMutation({
    ...inline,
    mutationFn: (id: number) => unwrap(cms.DELETE('/cms/roles/{id}', { params: { path: { id } } })),
    onSuccess: (_data, id) => {
      // Gone: refetching it would only answer 404.
      queryClient.removeQueries({ queryKey: [...ROLES_KEY, id], exact: true })
      return invalidate()
    },
  })
}
