import { describe, expect, it } from 'vitest'
import { checkDepartmentFields, departmentDeleteBlockedReason } from './departments'

describe('departmentDeleteBlockedReason', () => {
  it('never allows deleting the default department, web (§4)', () => {
    expect(departmentDeleteBlockedReason({ key: 'web', itemCount: 0 })).toMatch(/default/)
  })

  it('refuses while items belong to it', () => {
    expect(departmentDeleteBlockedReason({ key: 'rti', itemCount: 1 })).toBe(
      '1 item belongs to this department. Move them first.',
    )
    expect(departmentDeleteBlockedReason({ key: 'rti', itemCount: 4 })).toMatch(/^4 items/)
  })

  it('allows an empty department', () => {
    expect(departmentDeleteBlockedReason({ key: 'rti', itemCount: 0 })).toBeNull()
  })
})

describe('checkDepartmentFields', () => {
  it('checks the key as the backend does', () => {
    expect(checkDepartmentFields({ key: 'test-dept', name: 'Test' })).toEqual({})
    expect(checkDepartmentFields({ key: 'rti2', name: 'Test' })).toEqual({})
    for (const key of ['Test', 'test_dept', '-test', 'test-', 'test--dept', 'test dept']) {
      expect(checkDepartmentFields({ key, name: 'Test' }).key, key).toBeDefined()
    }
    expect(checkDepartmentFields({ key: '', name: 'Test' }).key).toBe('Enter a key.')
  })

  it('needs a name, and a whole number for the order', () => {
    expect(checkDepartmentFields({ name: ' ' }).name).toBe('Enter a name.')
    expect(checkDepartmentFields({ name: 'RTI', orderIndex: '2.5' }).orderIndex).toBeDefined()
    expect(checkDepartmentFields({ name: 'RTI', orderIndex: '3' })).toEqual({})
  })
})
