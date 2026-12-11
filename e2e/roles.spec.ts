import { expect, test, type Page } from '@playwright/test'
import type { components } from '../src/lib/api/schema'
import { mockApi, NEWS_EDITOR, startSession, SUPER_ADMIN } from './mock-api'

// cms-access-and-workflow.md §4: roles and departments.

type Schemas = components['schemas']

const role = (overrides: Partial<Schemas['RoleDto']>): Schemas['RoleDto'] => ({
  id: 0,
  name: '',
  description: null,
  isSystem: false,
  permissionCodes: [],
  allDepartments: false,
  departments: [],
  allLanguages: false,
  languageCodes: [],
  userCount: 0,
  ...overrides,
})

const ACTIONS = ['view', 'create', 'edit', 'submit', 'approve', 'delete']
const PERMISSIONS: Schemas['PermissionDto'][] = [
  ...['news:News', 'static:Static Page'].flatMap((entry) => {
    const [key, name] = entry.split(':')
    return ACTIONS.map((action) => ({
      code: `content.${key}.${action}`,
      module: `content.${key}`,
      action,
      description: `${name}: ${action}`,
    }))
  }),
  {
    code: 'media.upload',
    module: 'media',
    action: 'upload',
    description: 'Upload files to the media library',
  },
  { code: 'roles.manage', module: 'roles', action: 'manage', description: 'Create and edit roles' },
  { code: 'users.manage', module: 'users', action: 'manage', description: 'Manage CMS users' },
]

const DEPARTMENTS: Schemas['DepartmentDto'][] = [
  { id: 1, key: 'web', name: 'Web', isActive: true, orderIndex: 0, itemCount: 0 },
  { id: 2, key: 'rti', name: 'RTI', isActive: true, orderIndex: 1, itemCount: 4 },
  { id: 3, key: 'old', name: 'Old Office', isActive: false, orderIndex: 2, itemCount: 0 },
]

const LANGUAGES: Schemas['LanguageDto'][] = [
  { code: 'en', name: 'English', nativeName: 'English', isDefault: true, isActive: true },
  { code: 'hi', name: 'Hindi', nativeName: 'हिन्दी', isDefault: false, isActive: true },
]

const SUPER = role({
  id: 1,
  name: 'Super Admin',
  isSystem: true,
  allDepartments: true,
  allLanguages: true,
  userCount: 2,
})
const NEWS = role({
  id: 7,
  name: 'News Editor',
  permissionCodes: ['content.news.create', 'content.news.edit', 'content.news.view'],
  departments: [{ id: 1, key: 'web', name: 'Web' }],
  languageCodes: ['en'],
  userCount: 3,
})
const UNUSED = role({ id: 8, name: 'Unused Role', allDepartments: true, allLanguages: true })

const ROLE_MANAGER = {
  ...SUPER_ADMIN,
  id: 4,
  name: 'Kiran Patel',
  isSuperAdmin: false,
  roles: [{ id: 7, name: 'News Editor' }],
  permissions: ['roles.manage', 'departments.manage'],
}

async function backend(page: Page, me = SUPER_ADMIN) {
  await startSession(page.context())
  const api = await mockApi(page, { me })
  const roles = new Map([SUPER, NEWS, UNUSED].map((r) => [r.id, r]))
  api.on('GET', '/api/backend/cms/roles', () => ({ status: 200, body: [...roles.values()] }))
  for (const r of roles.values()) {
    api.on('GET', `/api/backend/cms/roles/${r.id}`, () => ({ status: 200, body: roles.get(r.id) }))
  }
  api.on('GET', '/api/backend/cms/permissions', () => ({ status: 200, body: PERMISSIONS }))
  api.on('GET', '/api/backend/cms/departments', () => ({ status: 200, body: DEPARTMENTS }))
  api.on('GET', '/api/backend/cms/languages', () => ({ status: 200, body: LANGUAGES }))
  return { api, roles }
}

test('create a role, and it appears in the list', async ({ page }) => {
  const { api, roles } = await backend(page)
  api.on('POST', '/api/backend/cms/roles', ({ body }) => {
    expect(body).toEqual({
      name: 'Test Role',
      description: 'For the test',
      permissionCodes: [
        'content.news.approve',
        'content.news.create',
        'content.news.delete',
        'content.news.edit',
        'content.news.submit',
        'content.news.view',
        'content.static.view',
        'media.upload',
      ],
      allDepartments: false,
      departmentIds: [2],
      allLanguages: true,
      languageCodes: [],
    })
    const created = role({
      id: 9,
      name: 'Test Role',
      description: 'For the test',
      allLanguages: true,
    })
    roles.set(9, { ...created, departments: [{ id: 2, key: 'rti', name: 'RTI' }] })
    return { status: 201, body: roles.get(9) }
  })

  await page.goto('/roles')
  await page.getByRole('link', { name: 'New role' }).click()
  await expect(page.getByRole('heading', { name: 'New role' })).toBeVisible()

  await page.getByLabel('Name').fill('Test Role')
  await page.getByLabel('Description').fill('For the test')

  // §4: "All" is explicit, and an empty list is called out.
  await expect(page.getByText('No departments chosen')).toBeVisible()
  await page.getByRole('combobox', { name: 'Departments' }).click()
  // Inactive departments are hidden from pickers.
  await expect(page.getByRole('option', { name: 'Old Office' })).toHaveCount(0)
  await page.getByRole('option', { name: 'RTI' }).click()
  await page.keyboard.press('Escape')
  await page.getByLabel('All languages').check()

  await page.getByLabel('News: every action').check()
  await page.getByLabel('View: every content type').check()
  await expect(page.getByLabel('View: every content type')).toBeChecked()
  await page.getByLabel(/Upload files to the media library/).check()

  await page.getByRole('button', { name: 'Create role' }).click()
  // The toast lasts 4 s from the moment it is raised, before the navigation that
  // follows, which can take longer than that: so look for it first.
  await expect(page.getByText('Role “Test Role” created.')).toBeVisible()
  await expect(page).toHaveURL(/\/roles$/)
  await expect(page.getByRole('link', { name: 'Test Role' })).toBeVisible()
})

test('a column toggle shows partly chosen columns, and a row toggle clears a row', async ({
  page,
}) => {
  await backend(page)
  await page.goto('/roles/7')
  // News Editor has view, create, edit on News only.
  const view = page.getByLabel('View: every content type')
  await expect(view).not.toBeChecked()
  await expect(view).toHaveAttribute('data-indeterminate', 'true')
  await page.getByLabel('News: every action').click()
  await expect(page.getByLabel('News: Approve')).toBeChecked()
  await page.getByLabel('News: every action').click()
  await expect(page.getByLabel('News: View')).not.toBeChecked()
  await expect(page.getByRole('button', { name: 'Save changes' })).toBeEnabled()
})

test('a system role is read-only', async ({ page }) => {
  await backend(page)
  await page.goto('/roles/1')
  await expect(page.getByText('System roles can’t be changed.')).toBeVisible()
  await expect(page.getByLabel('Name')).toBeDisabled()
  await expect(page.getByLabel('All departments')).toBeDisabled()
  await expect(page.getByLabel('News: View')).toBeDisabled()
  await expect(page.getByRole('button', { name: 'Save changes' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Delete role' })).toHaveCount(0)
})

test('a role in use can’t be deleted; an unused one can, after asking', async ({ page }) => {
  const { api, roles } = await backend(page)
  let deleted = 0
  api.on('DELETE', '/api/backend/cms/roles/8', () => {
    deleted++
    roles.delete(8)
    return { status: 204 }
  })

  await page.goto('/roles')
  const newsDelete = page.getByRole('button', { name: 'Delete News Editor' })
  await expect(newsDelete).toBeDisabled()
  await newsDelete.locator('..').hover()
  await expect(page.getByRole('tooltip')).toHaveText(
    '3 users have this role. Remove it from them first.',
  )
  await expect(page.getByRole('button', { name: 'Delete Super Admin' })).toBeDisabled()
  // Move off, so the tooltip doesn't cover the next row.
  await page.mouse.move(0, 0)
  await expect(page.getByRole('tooltip')).toHaveCount(0)

  await page.getByRole('button', { name: 'Delete Unused Role' }).click()
  const confirm = page.getByRole('dialog', { name: 'Delete the role “Unused Role”?' })
  await confirm.getByRole('button', { name: 'Cancel' }).click()
  await expect(confirm).toHaveCount(0)
  expect(deleted).toBe(0)

  await page.getByRole('button', { name: 'Delete Unused Role' }).click()
  await confirm.getByRole('button', { name: 'Delete' }).click()
  await expect(confirm).toHaveCount(0)
  expect(deleted).toBe(1)
  await expect(page.getByRole('link', { name: 'Unused Role' })).toHaveCount(0)
})

test.describe('as a role manager who isn’t a Super Admin', () => {
  test('a role they hold is read-only, and the backend’s refusal still shows', async ({ page }) => {
    const { api } = await backend(page, ROLE_MANAGER)
    await page.goto('/roles/7')
    await expect(
      page.getByText('You can’t change a role you have. Ask a Super Admin.'),
    ).toBeVisible()
    await expect(page.getByLabel('News: View')).toBeDisabled()
    await expect(page.getByRole('button', { name: 'Save changes' })).toHaveCount(0)

    api.on('PATCH', '/api/backend/cms/roles/8', () => ({
      status: 403,
      body: { message: 'You cannot change a role you have. Ask a Super Admin.', statusCode: 403 },
    }))
    await page.goto('/roles/8')
    await page.getByLabel('Name').fill('Renamed')
    await page.getByRole('button', { name: 'Save changes' }).click()
    await expect(
      page.getByText(
        "You don't have permission: You cannot change a role you have. Ask a Super Admin.",
      ),
    ).toBeVisible()
  })
})

// cms-access-and-workflow.md §11 item 4: until NID confirms who manages users,
// only Super Admins give users.manage (and roles.manage). Display only.
test.describe('users.manage and roles.manage', () => {
  const NOTE = 'Only a Super Admin can change this, until NID confirms who manages users.'

  test('a Super Admin can tick them', async ({ page }) => {
    await backend(page)
    await page.goto('/roles/new')
    await expect(page.getByLabel(/Manage CMS users/)).toBeEnabled()
    await expect(page.getByLabel(/Create and edit roles/)).toBeEnabled()
    await expect(page.getByText(NOTE)).toHaveCount(0)
  })

  test('anyone else sees them greyed out, with why, and a save keeps them as they were', async ({
    page,
  }) => {
    const { api, roles } = await backend(page, ROLE_MANAGER)
    roles.set(8, { ...UNUSED, permissionCodes: ['users.manage'] })

    await page.goto('/roles/new')
    await expect(page.getByLabel(/Manage CMS users/)).toBeDisabled()
    await expect(page.getByLabel(/Create and edit roles/)).toBeDisabled()
    await expect(page.getByText(NOTE)).toHaveCount(2)
    await expect(page.getByLabel(/Upload files to the media library/)).toBeEnabled()

    api.on('PATCH', '/api/backend/cms/roles/8', ({ body }) => {
      const { permissionCodes } = body as { permissionCodes: string[] }
      expect([...permissionCodes].sort()).toEqual(['media.upload', 'users.manage'])
      return { status: 200, body: roles.get(8) }
    })
    await page.goto('/roles/8')
    await expect(page.getByLabel(/Manage CMS users/)).toBeChecked()
    await expect(page.getByLabel(/Manage CMS users/)).toBeDisabled()
    await page.getByLabel(/Upload files to the media library/).check()
    await page.getByRole('button', { name: 'Save changes' }).click()
    await expect(page.getByText('Role saved.')).toBeVisible()
    expect(api.count('/api/backend/cms/roles/8', 200)).toBeGreaterThan(0)
  })
})

test('users.manage alone can read roles but not change them', async ({ page }) => {
  const { api } = await backend(page, {
    ...SUPER_ADMIN,
    id: 5,
    isSuperAdmin: false,
    roles: [{ id: 10, name: 'User Manager' }],
    permissions: ['users.manage'],
  })
  await page.goto('/roles')
  await expect(page.getByText('You can view roles, but not change them.')).toBeVisible()
  await expect(page.getByRole('link', { name: 'New role' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: /^Delete / })).toHaveCount(0)

  await page.getByRole('link', { name: 'News Editor' }).click()
  // Built from the role's own codes: GET /cms/permissions needs roles.manage.
  await expect(page.getByLabel('News: Edit')).toBeChecked()
  await expect(page.getByLabel('News: Edit')).toBeDisabled()
  expect(api.count('/api/backend/cms/permissions')).toBe(0)
})

test.describe('departments', () => {
  test('web and departments with items can’t be deleted', async ({ page }) => {
    const { api } = await backend(page)
    let deleted = 0
    api.on('DELETE', '/api/backend/cms/departments/3', () => {
      deleted++
      return { status: 204 }
    })
    await page.goto('/departments')
    await expect(page.getByRole('button', { name: 'Delete Web' })).toBeDisabled()
    await page.getByRole('button', { name: 'Delete Web' }).locator('..').hover()
    await expect(page.getByRole('tooltip')).toContainText('default department')
    await page.mouse.move(0, 0)
    await expect(page.getByRole('tooltip')).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Delete RTI' })).toBeDisabled()

    await page.getByRole('button', { name: 'Delete Old Office' }).click()
    const confirm = page.getByRole('dialog', { name: 'Delete the department “Old Office”?' })
    await confirm.getByRole('button', { name: 'Delete' }).click()
    await expect(confirm).toHaveCount(0)
    expect(deleted).toBe(1)
  })

  test('add one: the key is fixed, so the form says so', async ({ page }) => {
    const { api } = await backend(page)
    api.on('POST', '/api/backend/cms/departments', ({ body }) => {
      expect(body).toEqual({ key: 'test-dept', name: 'Test Department', orderIndex: 3 })
      return {
        status: 201,
        body: {
          id: 4,
          key: 'test-dept',
          name: 'Test Department',
          isActive: true,
          orderIndex: 3,
          itemCount: 0,
        },
      }
    })
    await page.goto('/departments')
    await page.getByRole('button', { name: 'Add department' }).click()
    const form = page.getByRole('dialog', { name: 'Add department' })
    await expect(form.getByText(/can’t be changed after the department is created/)).toBeVisible()
    await form.getByLabel('Key').fill('Test Dept')
    await form.getByLabel('Name').fill('Test Department')
    await form.getByRole('button', { name: 'Add department' }).click()
    await expect(form.getByText(/Lowercase letters and digits/)).toBeVisible()
    await form.getByLabel('Key').fill('test-dept')
    await form.getByRole('button', { name: 'Add department' }).click()
    await expect(form).toHaveCount(0)
  })

  test('everyone can list them; only departments.manage sees changes', async ({ page }) => {
    await backend(page, NEWS_EDITOR)
    await page.goto('/departments')
    await expect(page.getByRole('cell', { name: 'RTI', exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Add department' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: /^(Edit|Delete) / })).toHaveCount(0)
  })
})
