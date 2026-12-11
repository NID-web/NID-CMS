import { expect, test, type Page } from '@playwright/test'
import type { components } from '../src/lib/api/schema'
import { mockApi, startSession, SUPER_ADMIN } from './mock-api'

// cms-access-and-workflow.md §3 "Invite and password reset", screen H, and §4.

type Schemas = components['schemas']

const role = (id: number, name: string, isSystem = false): Schemas['RoleDto'] => ({
  id,
  name,
  description: null,
  isSystem,
  permissionCodes: [],
  allDepartments: true,
  departments: [],
  allLanguages: true,
  languageCodes: [],
  userCount: 1,
})

const ROLES = [role(1, 'Super Admin', true), role(7, 'News Editor'), role(8, 'User Manager')]

const user = (
  id: number,
  name: string,
  roleIds: number[],
  status: Schemas['UserDto']['status'] = 'ACTIVE',
): Schemas['UserDto'] => ({
  id,
  name,
  email: `${name.split(' ')[0].toLowerCase()}@example.invalid`,
  status,
  mustChangePassword: false,
  lastLoginAt: '2026-12-01T09:00:00.000Z',
  createdAt: '2026-11-01T09:00:00.000Z',
  roles: ROLES.filter((r) => roleIds.includes(r.id)).map(({ id, name }) => ({ id, name })),
})

// SUPER_ADMIN (id 1) is Asha Rao in mock-api.ts.
const asha = user(1, 'Asha Rao', [1])
const ravi = user(2, 'Ravi Kumar', [7])
const meera = user(3, 'Meera Shah', [1])
const kiran = user(4, 'Kiran Patel', [8])

/** Someone with users.manage who isn't a Super Admin. */
const USER_MANAGER = {
  ...SUPER_ADMIN,
  id: 4,
  name: 'Kiran Patel',
  isSuperAdmin: false,
  roles: [{ id: 8, name: 'User Manager' }],
  permissions: ['users.manage'],
}

async function usersBackend(page: Page, me = SUPER_ADMIN) {
  await startSession(page.context())
  const api = await mockApi(page, { me })
  const users = new Map([asha, ravi, meera, kiran].map((u) => [u.id, u]))
  api.on('GET', '/api/backend/cms/roles', () => ({ status: 200, body: ROLES }))
  api.on('GET', '/api/backend/cms/users', () => ({ status: 200, body: [...users.values()] }))
  for (const u of users.values()) {
    api.on('GET', `/api/backend/cms/users/${u.id}`, () => ({ status: 200, body: users.get(u.id) }))
  }
  return { api, users }
}

test('add a user, then copy the invite link', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  const { api } = await usersBackend(page)
  api.on('POST', '/api/backend/cms/users', ({ body }) => {
    expect(body).toEqual({ name: 'Priya Nair', email: 'priya@nid.edu', roleIds: [7] })
    return {
      status: 201,
      body: {
        user: user(5, 'Priya Nair', [7]),
        // CMS_BASE_URL unset on the backend: only the token comes back.
        inviteLink: {
          purpose: 'INVITE',
          url: null,
          token: 'invite-token-123',
          expiresAt: '2026-12-09T12:00:00.000Z',
        },
      },
    }
  })

  await page.goto('/users')
  await expect(page.getByRole('link', { name: 'Ravi Kumar' })).toBeVisible()
  await page.getByRole('button', { name: 'Add user' }).click()

  const form = page.getByRole('dialog', { name: 'Add user' })
  // A Super Admin may give the Super Admin role.
  await expect(form.getByLabel('Super Admin')).toBeVisible()
  // At least one role.
  await form.getByLabel('Name').fill('Priya Nair')
  await form.getByLabel('Email').fill('priya@nid.edu')
  await form.getByRole('button', { name: 'Add user' }).click()
  await expect(form.getByText('Choose at least one role.')).toBeVisible()
  expect(api.count('/api/backend/cms/users', 201)).toBe(0)

  await form.getByLabel('News Editor').check()
  const listLoads = api.count('/api/backend/cms/users', 200)
  await form.getByRole('button', { name: 'Add user' }).click()

  const linkDialog = page.getByRole('dialog', { name: 'Invite link for Priya Nair' })
  await expect(linkDialog).toBeVisible()
  await expect(linkDialog.getByText('This link is shown only once')).toBeVisible()
  await expect(linkDialog.getByText(/Valid until .* \(3 days\)/)).toBeVisible()
  const link = 'http://localhost:3001/set-password#token=invite-token-123'
  await expect(linkDialog.getByLabel('Link')).toHaveValue(link)

  // Losing the dialog would lose the link: only Done closes it.
  await page.keyboard.press('Escape')
  await page.mouse.click(5, 5)
  await expect(linkDialog).toBeVisible()

  await linkDialog.getByRole('button', { name: 'Copy' }).click()
  await expect(linkDialog.getByRole('button', { name: 'Copied' })).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(link)

  await linkDialog.getByRole('button', { name: 'Done' }).click()
  await expect(linkDialog).toHaveCount(0)
  // The list was refetched after the change.
  expect(api.count('/api/backend/cms/users', 200)).toBeGreaterThan(listLoads)
})

test('deactivating asks first, and says it logs them out everywhere', async ({ page }) => {
  const { api, users } = await usersBackend(page)
  let deactivations = 0
  api.on('POST', '/api/backend/cms/users/2/deactivate', () => {
    deactivations++
    users.set(2, { ...ravi, status: 'INACTIVE' })
    return { status: 200, body: users.get(2) }
  })

  await page.goto('/users/2')
  await page.getByRole('button', { name: 'Deactivate' }).click()
  const confirm = page.getByRole('dialog', { name: 'Deactivate Ravi Kumar?' })
  await expect(confirm.getByText(/logged out everywhere immediately/)).toBeVisible()
  await confirm.getByRole('button', { name: 'Cancel' }).click()
  // Wait out the closing fade: until it ends, the page behind is aria-hidden and
  // "Deactivate" finds the dialog's own confirm button, not the page's.
  await expect(confirm).toHaveCount(0)
  expect(deactivations).toBe(0)

  await page.getByRole('button', { name: 'Deactivate' }).click()
  await confirm.getByRole('button', { name: 'Deactivate' }).click()
  await expect(confirm).toHaveCount(0)
  expect(deactivations).toBe(1)
  await expect(page.getByText('Inactive', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Activate' })).toBeVisible()
  // Links need an active account.
  await expect(page.getByRole('button', { name: 'Get reset link' })).toBeDisabled()
})

test('the backend’s refusal is shown as it gave it', async ({ page }) => {
  const { api } = await usersBackend(page)
  api.on('POST', '/api/backend/cms/users/3/deactivate', () => ({
    status: 400,
    body: {
      message: 'This is the last active Super Admin. Make someone else Super Admin first.',
      statusCode: 400,
    },
  }))

  await page.goto('/users/3')
  await page.getByRole('button', { name: 'Deactivate' }).click()
  const confirm = page.getByRole('dialog', { name: 'Deactivate Meera Shah?' })
  await confirm.getByRole('button', { name: 'Deactivate' }).click()
  await expect(
    confirm.getByText('This is the last active Super Admin. Make someone else Super Admin first.'),
  ).toBeVisible()
})

test('nobody is offered to deactivate their own account', async ({ page }) => {
  await usersBackend(page)
  await page.goto('/users/1')
  await expect(page.getByText('You can’t deactivate your own account.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Deactivate' })).toHaveCount(0)
  // Your own password is changed on Change password, not with a link.
  await expect(page.getByRole('button', { name: 'Get reset link' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Get invite link' })).toHaveCount(0)
})

test('a reset link from the user page', async ({ page }) => {
  const { api } = await usersBackend(page)
  api.on('POST', '/api/backend/cms/users/2/links', ({ body }) => {
    expect(body).toEqual({ purpose: 'RESET' })
    return {
      status: 201,
      body: {
        purpose: 'RESET',
        url: 'https://admin.nid.edu/set-password#token=reset-token',
        token: 'reset-token',
        expiresAt: '2026-12-06T13:00:00.000Z',
      },
    }
  })

  await page.goto('/users/2')
  await page.getByRole('button', { name: 'Get reset link' }).click()
  const dialog = page.getByRole('dialog', { name: 'Password reset link for Ravi Kumar' })
  await expect(dialog.getByLabel('Link')).toHaveValue(
    'https://admin.nid.edu/set-password#token=reset-token',
  )
  await expect(dialog.getByText(/\(1 hour\).*earlier link .* no longer works/)).toBeVisible()
})

test.describe('as a user manager who isn’t a Super Admin', () => {
  test('the Super Admin role isn’t offered', async ({ page }) => {
    await usersBackend(page, USER_MANAGER)
    await page.goto('/users')
    await page.getByRole('button', { name: 'Add user' }).click()
    const form = page.getByRole('dialog', { name: 'Add user' })
    await expect(form.getByLabel('News Editor')).toBeVisible()
    await expect(form.getByLabel('Super Admin')).toHaveCount(0)

    await page.goto('/users/2')
    await expect(page.getByLabel('News Editor')).toBeChecked()
    await expect(page.getByLabel('Super Admin')).toHaveCount(0)
  })

  test('a Super Admin’s account is read-only', async ({ page }) => {
    await usersBackend(page, USER_MANAGER)
    await page.goto('/users/3')
    await expect(
      page.getByText('Only a Super Admin can change a Super Admin’s account.'),
    ).toBeVisible()
    await expect(page.getByLabel('Name')).toBeDisabled()
    await expect(page.getByRole('button', { name: 'Save details' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Save roles' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Get reset link' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Get invite link' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Deactivate' })).toHaveCount(0)
  })

  test('their own roles are read-only: no granting themselves more', async ({ page }) => {
    await usersBackend(page, USER_MANAGER)
    await page.goto('/users/4')
    await expect(
      page.getByText('You can’t change your own roles. Ask a Super Admin.'),
    ).toBeVisible()
    await expect(page.getByRole('button', { name: 'Save roles' })).toHaveCount(0)
    await expect(page.getByLabel('News Editor')).toHaveCount(0)
    // Their own name and email are still theirs to fix.
    await expect(page.getByRole('button', { name: 'Save details' })).toBeVisible()
  })

  test('a 403 from the backend shows its reason', async ({ page }) => {
    const { api } = await usersBackend(page, USER_MANAGER)
    api.on('PATCH', '/api/backend/cms/users/2', () => ({
      status: 403,
      body: { message: 'Only a Super Admin can manage a Super Admin', statusCode: 403 },
    }))
    await page.goto('/users/2')
    await page.getByLabel('Name').fill('Ravi K.')
    await page.getByRole('button', { name: 'Save details' }).click()
    await expect(
      page.getByText("You don't have permission: Only a Super Admin can manage a Super Admin"),
    ).toBeVisible()
  })
})
