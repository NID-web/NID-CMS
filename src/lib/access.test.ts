import { describe, expect, it } from 'vitest'
import { navItemsFor } from '@/components/shell/nav'
import type { Me } from '@/lib/api/client'
import { can } from './access'

const me = (overrides: Partial<Me> = {}): Me => ({
  id: 1,
  name: 'Asha Rao',
  email: 'asha@example.invalid',
  mustChangePassword: false,
  isSuperAdmin: false,
  roles: [],
  permissions: [],
  allDepartments: false,
  departments: [],
  allLanguages: false,
  languages: [],
  ...overrides,
})

describe('can', () => {
  it('checks the permission list', () => {
    expect(can(me({ permissions: ['users.manage'] }), 'users.manage')).toBe(true)
    expect(can(me({ permissions: ['content.news.view'] }), 'users.manage')).toBe(false)
  })

  it('lets a Super Admin through everything', () => {
    expect(can(me({ isSuperAdmin: true }), 'roles.manage')).toBe(true)
  })

  it('refuses without a user', () => {
    expect(can(undefined, 'users.manage')).toBe(false)
  })
})

describe('navItemsFor', () => {
  const labels = (user: Me) => navItemsFor(user).map((item) => item.label)

  it('shows Users and Roles only with their permissions; Departments to everyone', () => {
    expect(labels(me({ permissions: ['content.news.view'] }))).toEqual(['Dashboard', 'Departments'])
    expect(labels(me({ permissions: ['users.manage'] }))).toEqual([
      'Dashboard',
      'Users',
      'Departments',
    ])
    expect(labels(me({ isSuperAdmin: true }))).toEqual([
      'Dashboard',
      'Users',
      'Roles',
      'Departments',
    ])
  })
})
