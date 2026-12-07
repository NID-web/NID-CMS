import { describe, expect, it } from 'vitest'
import type { Me } from '@/lib/api/client'
import {
  assignableRoles,
  canChangeRoles,
  canDeactivate,
  canManageAccount,
  filterUsers,
  isSuperAdminAccount,
  type Role,
  type User,
} from './users'

const role = (id: number, name: string, isSystem = false): Role => ({
  id,
  name,
  description: null,
  isSystem,
  permissionCodes: [],
  allDepartments: false,
  departments: [],
  allLanguages: false,
  languageCodes: [],
  userCount: 0,
})

const ROLES = [role(1, 'Super Admin', true), role(2, 'News Editor'), role(3, 'Web Content Admin')]

const user = (
  id: number,
  name: string,
  email: string,
  roleIds: number[],
  status: User['status'] = 'ACTIVE',
): User => ({
  id,
  name,
  email,
  status,
  mustChangePassword: false,
  lastLoginAt: null,
  createdAt: '2026-12-01T00:00:00.000Z',
  roles: ROLES.filter((r) => roleIds.includes(r.id)).map(({ id, name }) => ({ id, name })),
})

const me = (id: number, isSuperAdmin: boolean): Me => ({
  id,
  name: 'Me',
  email: 'me@example.invalid',
  mustChangePassword: false,
  isSuperAdmin,
  roles: [],
  permissions: ['users.manage'],
  allDepartments: true,
  departments: [],
  allLanguages: true,
  languages: [],
})

const superAdmin = user(1, 'Asha Rao', 'asha@example.invalid', [1])
const editor = user(2, 'Ravi Kumar', 'ravi@example.invalid', [2])

describe('Super Admin rules (cms-access-and-workflow.md §4)', () => {
  it('recognises a Super Admin account by the system role', () => {
    expect(isSuperAdminAccount(superAdmin, ROLES)).toBe(true)
    expect(isSuperAdminAccount(editor, ROLES)).toBe(false)
    // A custom role that merely shares the name isn't the system role.
    expect(isSuperAdminAccount(superAdmin, [role(1, 'Super Admin', false)])).toBe(false)
  })

  it('lets only a Super Admin manage a Super Admin’s account', () => {
    expect(canManageAccount(me(9, true), superAdmin, ROLES)).toBe(true)
    expect(canManageAccount(me(9, false), superAdmin, ROLES)).toBe(false)
    expect(canManageAccount(me(9, false), editor, ROLES)).toBe(true)
  })

  it('offers the Super Admin role only to a Super Admin', () => {
    expect(assignableRoles(me(9, true), ROLES).map((r) => r.id)).toEqual([1, 2, 3])
    expect(assignableRoles(me(9, false), ROLES).map((r) => r.id)).toEqual([2, 3])
  })

  it('never offers to deactivate your own account', () => {
    expect(canDeactivate(me(1, true), superAdmin, ROLES)).toBe(false)
    expect(canDeactivate(me(9, true), superAdmin, ROLES)).toBe(true)
    expect(canDeactivate(me(9, false), superAdmin, ROLES)).toBe(false)
    expect(canDeactivate(me(9, true), { ...editor, status: 'INACTIVE' }, ROLES)).toBe(false)
  })

  it('keeps a non-Super Admin off their own roles: no granting themselves more', () => {
    expect(canChangeRoles(me(2, false), editor, ROLES)).toBe(false)
    expect(canChangeRoles(me(9, false), editor, ROLES)).toBe(true)
    expect(canChangeRoles(me(9, false), superAdmin, ROLES)).toBe(false)
    expect(canChangeRoles(me(1, true), superAdmin, ROLES)).toBe(true)
  })
})

describe('filterUsers', () => {
  const users = [superAdmin, editor, user(3, 'Meera Shah', 'meera@nid.edu', [2, 3], 'INACTIVE')]
  const ids = (list: User[]) => list.map((u) => u.id)

  it('searches name and email, ignoring case and spaces', () => {
    expect(ids(filterUsers(users, { search: '  RAVI ', status: '', roleId: '' }))).toEqual([2])
    expect(ids(filterUsers(users, { search: 'nid.edu', status: '', roleId: '' }))).toEqual([3])
  })

  it('filters by status and role together', () => {
    expect(ids(filterUsers(users, { search: '', status: 'ACTIVE', roleId: 2 }))).toEqual([2])
    expect(ids(filterUsers(users, { search: '', status: '', roleId: 2 }))).toEqual([2, 3])
    expect(ids(filterUsers(users, { search: '', status: 'INACTIVE', roleId: '' }))).toEqual([3])
  })
})
