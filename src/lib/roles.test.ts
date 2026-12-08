import { describe, expect, it } from 'vitest'
import type { Me } from '@/lib/api/client'
import {
  checkRoleForm,
  departmentsSummary,
  EMPTY_ROLE_FORM,
  languagesSummary,
  roleBody,
  roleDeleteBlockedReason,
  roleReadOnlyReason,
  roleToForm,
  type Role,
} from './roles'

const me = (overrides: Partial<Me> = {}): Me => ({
  id: 1,
  name: 'Kiran Patel',
  email: 'kiran@example.invalid',
  mustChangePassword: false,
  isSuperAdmin: false,
  roles: [{ id: 9, name: 'Role Manager' }],
  permissions: ['roles.manage'],
  allDepartments: false,
  departments: [],
  allLanguages: false,
  languages: [],
  ...overrides,
})

const role = (overrides: Partial<Role> = {}): Role => ({
  id: 7,
  name: 'RTI Editor',
  description: null,
  isSystem: false,
  permissionCodes: ['content.static.edit'],
  allDepartments: false,
  departments: [{ id: 3, key: 'rti', name: 'RTI' }],
  allLanguages: false,
  languageCodes: ['en'],
  userCount: 0,
  ...overrides,
})

describe('roleReadOnlyReason', () => {
  it('lets roles.manage change an ordinary role', () => {
    expect(roleReadOnlyReason(me(), role())).toBeNull()
  })

  it('keeps system roles read-only, even for a Super Admin', () => {
    expect(roleReadOnlyReason(me({ isSuperAdmin: true }), role({ isSystem: true }))).toMatch(
      /System roles/,
    )
  })

  it('keeps a non-Super Admin off a role they hold (§4)', () => {
    expect(roleReadOnlyReason(me(), role({ id: 9 }))).toMatch(/role you have/)
    expect(roleReadOnlyReason(me({ isSuperAdmin: true }), role({ id: 9 }))).toBeNull()
  })

  it('makes everything read-only without roles.manage', () => {
    expect(roleReadOnlyReason(me({ permissions: ['users.manage'] }), role())).toMatch(/view/)
  })
})

describe('roleDeleteBlockedReason', () => {
  it('allows deleting a role nobody has', () => {
    expect(roleDeleteBlockedReason(me(), role())).toBeNull()
  })

  it('refuses while users have it', () => {
    expect(roleDeleteBlockedReason(me(), role({ userCount: 1 }))).toBe(
      '1 user has this role. Remove it from them first.',
    )
    expect(roleDeleteBlockedReason(me(), role({ userCount: 3 }))).toMatch(/^3 users have/)
  })

  it('refuses for system roles', () => {
    expect(roleDeleteBlockedReason(me(), role({ isSystem: true }))).toMatch(/System roles/)
  })
})

describe('summaries', () => {
  it('names the departments, or All', () => {
    expect(departmentsSummary(role())).toBe('RTI')
    expect(departmentsSummary(role({ allDepartments: true }))).toBe('All departments')
    expect(departmentsSummary(role({ departments: [] }))).toBe('None')
  })

  it('names the languages, or All', () => {
    const languages = [
      { code: 'en', name: 'English', nativeName: null, isDefault: true, isActive: true },
    ]
    expect(languagesSummary(role(), languages)).toBe('English')
    expect(languagesSummary(role({ allLanguages: true }), languages)).toBe('All languages')
    expect(languagesSummary(role({ languageCodes: ['hi'] }), languages)).toBe('hi')
  })
})

describe('roleBody', () => {
  it('sends the lists in full, and empty when All is on', () => {
    expect(roleBody(roleToForm(role()))).toEqual({
      name: 'RTI Editor',
      description: '',
      permissionCodes: ['content.static.edit'],
      allDepartments: false,
      departmentIds: [3],
      allLanguages: false,
      languageCodes: ['en'],
    })
    expect(
      roleBody({ ...roleToForm(role()), allDepartments: true, allLanguages: true }),
    ).toMatchObject({ departmentIds: [], languageCodes: [] })
  })

  it('doesn’t depend on the order things were picked in', () => {
    const form = {
      ...EMPTY_ROLE_FORM,
      name: 'X',
      departmentIds: [3, 1],
      permissionCodes: ['b', 'a'],
    }
    const again = { ...form, departmentIds: [1, 3], permissionCodes: ['a', 'b'] }
    expect(JSON.stringify(roleBody(form))).toBe(JSON.stringify(roleBody(again)))
  })

  it('starts a new role with no departments or languages: "All" is explicit (§4)', () => {
    expect(EMPTY_ROLE_FORM.allDepartments).toBe(false)
    expect(EMPTY_ROLE_FORM.allLanguages).toBe(false)
  })
})

describe('checkRoleForm', () => {
  it('needs a name within the backend’s limits', () => {
    expect(checkRoleForm({ ...EMPTY_ROLE_FORM, name: '  ' }).name).toBe('Enter a name.')
    expect(checkRoleForm({ ...EMPTY_ROLE_FORM, name: 'x'.repeat(101) }).name).toMatch(/100/)
    expect(checkRoleForm({ ...EMPTY_ROLE_FORM, name: 'Test Role' })).toEqual({})
  })
})
