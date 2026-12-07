import { can } from '@/lib/access'
import type { Me } from '@/lib/api/client'
import type { components } from '@/lib/api/schema'

type Schemas = components['schemas']
export type Role = Schemas['RoleDto']
export type Language = Schemas['LanguageDto']
export type RoleBody = Schemas['CreateRoleDto']

// Everything here decides what to show, for display only: the backend checks
// every call and has the last word (CLAUDE.md). Rules from
// cms-access-and-workflow.md §4 "Roles".

/** §4 APIs: GET /cms/roles is open to roles.manage or users.manage. */
export const ROLES_READ_PERMISSIONS = ['roles.manage', 'users.manage'] as const

/** CreateRoleDto and UpdateRoleDto's limits (the backend's validators). */
export const ROLE_NAME_MAX = 100
export const ROLE_DESCRIPTION_MAX = 500

/** Why `me` can't change this role, in the backend's words; null if they can. */
export function roleReadOnlyReason(me: Me, role: Pick<Role, 'id' | 'isSystem'>): string | null {
  if (!can(me, 'roles.manage')) return 'You can view roles, but not change them.'
  if (role.isSystem) return 'System roles can’t be changed.'
  // §4: "A non-Super Admin can't change a role they hold".
  if (!me.isSuperAdmin && me.roles.some((held) => held.id === role.id)) {
    return 'You can’t change a role you have. Ask a Super Admin.'
  }
  return null
}

const users = (count: number) => (count === 1 ? '1 user has' : `${count} users have`)

/** §4: "A role can be deleted only when no user has it." Null if it can be deleted. */
export function roleDeleteBlockedReason(
  me: Me,
  role: Pick<Role, 'id' | 'isSystem' | 'userCount'>,
): string | null {
  return (
    roleReadOnlyReason(me, role) ??
    (role.userCount > 0 ? `${users(role.userCount)} this role. Remove it from them first.` : null)
  )
}

export function departmentsSummary(role: Pick<Role, 'allDepartments' | 'departments'>): string {
  if (role.allDepartments) return 'All departments'
  return role.departments.map((department) => department.name).join(', ') || 'None'
}

export function languagesSummary(
  role: Pick<Role, 'allLanguages' | 'languageCodes'>,
  languages: readonly Language[] | undefined,
): string {
  if (role.allLanguages) return 'All languages'
  const name = (code: string) => languages?.find((language) => language.code === code)?.name ?? code
  return role.languageCodes.map(name).join(', ') || 'None'
}

export interface RoleForm {
  name: string
  description: string
  permissionCodes: string[]
  allDepartments: boolean
  departmentIds: number[]
  allLanguages: boolean
  languageCodes: string[]
}

export const EMPTY_ROLE_FORM: RoleForm = {
  name: '',
  description: '',
  permissionCodes: [],
  // §4: "All" is an explicit choice, so a new role starts with none.
  allDepartments: false,
  departmentIds: [],
  allLanguages: false,
  languageCodes: [],
}

export function roleToForm(role: Role): RoleForm {
  return {
    name: role.name,
    description: role.description ?? '',
    permissionCodes: [...role.permissionCodes].sort(),
    allDepartments: role.allDepartments,
    departmentIds: role.departments.map((department) => department.id),
    allLanguages: role.allLanguages,
    languageCodes: [...role.languageCodes],
  }
}

/**
 * The body for POST, and for PATCH, which takes the same fields: every list is
 * sent in full and replaces the old one. With "All" on, the backend ignores
 * and clears the list, so it's sent empty.
 */
export function roleBody(form: RoleForm): RoleBody {
  return {
    name: form.name.trim(),
    description: form.description.trim(),
    // Sorted, so two forms with the same choices give the same body.
    permissionCodes: [...form.permissionCodes].sort(),
    allDepartments: form.allDepartments,
    departmentIds: form.allDepartments ? [] : [...form.departmentIds].sort((a, b) => a - b),
    allLanguages: form.allLanguages,
    languageCodes: form.allLanguages ? [] : [...form.languageCodes].sort(),
  }
}

export interface RoleFormErrors {
  name?: string
  description?: string
}

/** Checked before sending, for quick feedback; the backend validates again. */
export function checkRoleForm(form: RoleForm): RoleFormErrors {
  const errors: RoleFormErrors = {}
  const name = form.name.trim()
  if (!name) errors.name = 'Enter a name.'
  else if (name.length > ROLE_NAME_MAX) errors.name = `At most ${ROLE_NAME_MAX} characters.`
  if (form.description.trim().length > ROLE_DESCRIPTION_MAX) {
    errors.description = `At most ${ROLE_DESCRIPTION_MAX} characters.`
  }
  return errors
}
