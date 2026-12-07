import type { components } from '@/lib/api/schema'

export type Department = components['schemas']['DepartmentDto']

// For display only: the backend checks every call (CLAUDE.md). Rules from
// cms-access-and-workflow.md §4 "Departments".

/** The default department: imported items go to it, so it can't be deleted. */
export const DEFAULT_DEPARTMENT_KEY = 'web'

/** CreateDepartmentDto's rules for the key (the backend's validators). */
export const DEPARTMENT_KEY_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/
export const DEPARTMENT_KEY_MAX = 50
export const DEPARTMENT_NAME_MAX = 100

/** Why this department can't be deleted, close to the backend's words; null if it can. */
export function departmentDeleteBlockedReason(
  department: Pick<Department, 'key' | 'itemCount'>,
): string | null {
  if (department.key === DEFAULT_DEPARTMENT_KEY) {
    return 'The default department can’t be deleted: new imported items go to it.'
  }
  if (department.itemCount > 0) {
    const items =
      department.itemCount === 1 ? '1 item belongs' : `${department.itemCount} items belong`
    return `${items} to this department. Move them first.`
  }
  return null
}

export interface DepartmentFieldErrors {
  key?: string
  name?: string
  orderIndex?: string
}

/** Checked before sending, for quick feedback; the backend validates again. */
export function checkDepartmentFields(fields: {
  key?: string
  name: string
  orderIndex?: string
}): DepartmentFieldErrors {
  const errors: DepartmentFieldErrors = {}
  if (fields.key !== undefined) {
    const key = fields.key.trim()
    if (!key) errors.key = 'Enter a key.'
    else if (key.length > DEPARTMENT_KEY_MAX)
      errors.key = `At most ${DEPARTMENT_KEY_MAX} characters.`
    else if (!DEPARTMENT_KEY_PATTERN.test(key)) {
      errors.key = 'Lowercase letters and digits, with single hyphens between words (e.g. rti).'
    }
  }
  const name = fields.name.trim()
  if (!name) errors.name = 'Enter a name.'
  else if (name.length > DEPARTMENT_NAME_MAX)
    errors.name = `At most ${DEPARTMENT_NAME_MAX} characters.`
  if (fields.orderIndex !== undefined && !/^-?\d+$/.test(fields.orderIndex.trim())) {
    errors.orderIndex = 'Enter a whole number.'
  }
  return errors
}
