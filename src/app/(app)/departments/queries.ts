'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { cms, ME_QUERY_KEY, unwrap } from '@/lib/api/client'
import { DEPARTMENTS_KEY, ROLES_KEY } from '@/lib/api/query-keys'
import type { components } from '@/lib/api/schema'

type Schemas = components['schemas']

/** Every logged-in user may list departments (cms-access-and-workflow.md §4 APIs). */
export function useDepartments() {
  return useQuery({
    queryKey: DEPARTMENTS_KEY,
    queryFn: () => unwrap(cms.GET('/cms/departments')),
  })
}

function useInvalidateDepartments() {
  const queryClient = useQueryClient()
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: DEPARTMENTS_KEY }),
      // Roles list their departments by name, and a deleted one drops off them.
      queryClient.invalidateQueries({ queryKey: ROLES_KEY }),
      queryClient.invalidateQueries({ queryKey: ME_QUERY_KEY }),
    ])
}

const inline = { meta: { inlineErrors: true } } as const

export function useCreateDepartment() {
  const invalidate = useInvalidateDepartments()
  return useMutation({
    ...inline,
    mutationFn: (body: Schemas['CreateDepartmentDto']) =>
      unwrap(cms.POST('/cms/departments', { body })),
    onSuccess: () => invalidate(),
  })
}

export function useUpdateDepartment(id: number) {
  const invalidate = useInvalidateDepartments()
  return useMutation({
    ...inline,
    mutationFn: (body: Schemas['UpdateDepartmentDto']) =>
      unwrap(cms.PATCH('/cms/departments/{id}', { params: { path: { id } }, body })),
    onSuccess: () => invalidate(),
  })
}

export function useDeleteDepartment() {
  const invalidate = useInvalidateDepartments()
  return useMutation({
    ...inline,
    mutationFn: (id: number) =>
      unwrap(cms.DELETE('/cms/departments/{id}', { params: { path: { id } } })),
    onSuccess: () => invalidate(),
  })
}
