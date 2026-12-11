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

  it('accepts any one of several', () => {
    const manager = me({ permissions: ['users.manage'] })
    expect(can(manager, ['roles.manage', 'users.manage'])).toBe(true)
    expect(can(manager, ['roles.manage', 'departments.manage'])).toBe(false)
  })

  it('refuses without a user', () => {
    expect(can(undefined, 'users.manage')).toBe(false)
  })
})

describe('navItemsFor', () => {
  const labels = (user: Me) => navItemsFor(user).map((item) => item.label)

  it('shows Users and Roles only with their permissions; Media, Approvals and Departments to everyone', () => {
    expect(labels(me({ permissions: ['content.news.view'] }))).toEqual([
      'Dashboard',
      'Media',
      'Approvals',
      'Departments',
    ])
    // users.manage may read roles, as the backend allows GET /cms/roles for it.
    expect(labels(me({ permissions: ['users.manage'] }))).toEqual([
      'Dashboard',
      'Media',
      'Approvals',
      'Users',
      'Roles',
      'Departments',
    ])
    expect(labels(me({ permissions: ['roles.manage'] }))).toEqual([
      'Dashboard',
      'Media',
      'Approvals',
      'Roles',
      'Departments',
    ])
    // The approval switch is the Super Admin's alone (cms-access-and-workflow.md §5.3).
    expect(labels(me({ isSuperAdmin: true }))).toEqual([
      'Dashboard',
      'Media',
      'Approvals',
      'Menus',
      'Site',
      'Tags',
      'Users',
      'Roles',
      'Departments',
      'Approval setting',
    ])
  })

  it('shows Menus, Site and Tags each with its own permission (cms-guide.md §10)', () => {
    const admin = (permissions: string[]) =>
      labels(me({ permissions })).filter((l) => ['Menus', 'Site', 'Tags'].includes(l))
    expect(admin(['navigation.manage'])).toEqual(['Menus'])
    expect(admin(['site.manage'])).toEqual(['Site'])
    expect(admin(['taxonomies.manage'])).toEqual(['Tags'])
    expect(admin(['content.news.edit'])).toEqual([])
  })
})
