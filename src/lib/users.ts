import type { Me } from '@/lib/api/client'
import type { components } from '@/lib/api/schema'

export type User = components['schemas']['UserDto']
export type Role = components['schemas']['RoleDto']
export type UserStatus = User['status']

// Everything here decides what to show, for display only: the backend checks
// every call and has the last word (CLAUDE.md). Rules from
// cms-access-and-workflow.md §4.

export const STATUS_LABEL: Record<UserStatus, string> = {
  ACTIVE: 'Active',
  INACTIVE: 'Inactive',
  LOCKED: 'Locked',
}

/** As the backend tells the role apart: the system role named Super Admin. */
export function isSuperAdminRole(role: Pick<Role, 'isSystem' | 'name'>): boolean {
  return role.isSystem && role.name === 'Super Admin'
}

/** UserDto lists roles by id and name only; the roles list says which is Super Admin. */
export function isSuperAdminAccount(user: Pick<User, 'roles'>, roles: readonly Role[]): boolean {
  const ids = new Set(roles.filter(isSuperAdminRole).map((role) => role.id))
  return user.roles.some((role) => ids.has(role.id))
}

/**
 * §4: only a Super Admin can edit, deactivate or create a link for a Super
 * Admin's account.
 */
export function canManageAccount(
  me: Me,
  user: Pick<User, 'roles'>,
  roles: readonly Role[],
): boolean {
  return me.isSuperAdmin || !isSuperAdminAccount(user, roles)
}

/** §4: nobody can deactivate themselves. The last-Super-Admin rule is left to the backend. */
export function canDeactivate(
  me: Me,
  user: Pick<User, 'id' | 'roles' | 'status'>,
  roles: readonly Role[],
): boolean {
  return user.id !== me.id && user.status === 'ACTIVE' && canManageAccount(me, user, roles)
}

/**
 * §4: "no granting themselves more". The backend only guards the Super Admin
 * role here today (BUILD-PROMPTS.md, "For Sharmila" #8), so a non-Super Admin
 * with users.manage is kept off their own roles here, for display only.
 */
export function canChangeRoles(me: Me, user: Pick<User, 'id' | 'roles'>, roles: readonly Role[]) {
  return canManageAccount(me, user, roles) && (me.isSuperAdmin || user.id !== me.id)
}

/** §4: only a Super Admin can give or remove the Super Admin role, so only they see it. */
export function assignableRoles(me: Me, roles: readonly Role[]): Role[] {
  return me.isSuperAdmin ? [...roles] : roles.filter((role) => !isSuperAdminRole(role))
}

export interface UserFilter {
  search: string
  status: UserStatus | ''
  roleId: number | ''
}

/** GET /cms/users has no query parameters, so the list is filtered here. */
export function filterUsers(users: readonly User[], filter: UserFilter): User[] {
  const search = filter.search.trim().toLowerCase()
  return users.filter(
    (user) =>
      (!search ||
        user.name.toLowerCase().includes(search) ||
        user.email.toLowerCase().includes(search)) &&
      (!filter.status || user.status === filter.status) &&
      (filter.roleId === '' || user.roles.some((role) => role.id === filter.roleId)),
  )
}

/** CreateUserDto and UpdateUserDto: name up to 200 characters. */
export const NAME_MAX = 200

export interface UserFieldErrors {
  name?: string
  email?: string
}

/** Checked before sending, for quick feedback; the backend validates again. */
export function checkUserFields(name: string, email: string): UserFieldErrors {
  const errors: UserFieldErrors = {}
  if (!name.trim()) errors.name = 'Enter a name.'
  else if (name.trim().length > NAME_MAX) errors.name = `At most ${NAME_MAX} characters.`
  // A light check; the backend's IsEmail is the real one.
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) errors.email = 'Enter an email address.'
  return errors
}
