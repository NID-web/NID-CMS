import { expect, test } from '@playwright/test'
import { mockApi, startSession, SUPER_ADMIN } from './mock-api'

// cms-access-and-workflow.md §3, screens A, B, C, E and F.

test('login → dashboard', async ({ page, context }) => {
  const api = await mockApi(page)
  api.on('POST', '/api/auth/login', async ({ body }) => {
    expect(body).toEqual({ email: 'asha@example.invalid', password: 'right password' })
    await startSession(context)
    return { status: 200, body: { mustChangePassword: false } }
  })

  await page.goto('/')
  await expect(page).toHaveURL('/login?next=%2F')
  await expect(page.getByText('Forgot your password? Contact your admin.')).toBeVisible()

  await page.getByLabel('Email').fill('asha@example.invalid')
  await page.getByLabel(/^Password/).fill('right password')
  await page.getByRole('button', { name: 'Log in' }).click()

  await expect(page).toHaveURL('/')
  await expect(page.getByRole('heading', { name: 'Welcome, Asha Rao' })).toBeVisible()
  const nav = page.getByRole('navigation', { name: 'Main' })
  for (const item of ['Dashboard', 'Users', 'Roles', 'Departments']) {
    await expect(nav.getByRole('link', { name: item })).toBeVisible()
  }
})

test('login goes to `next`, and shows the backend’s message on 401', async ({ page, context }) => {
  const api = await mockApi(page)
  let attempts = 0
  api.on('POST', '/api/auth/login', async () => {
    if (++attempts === 1) {
      return { status: 401, body: { message: 'Invalid email or password' } }
    }
    await startSession(context)
    return { status: 200, body: { mustChangePassword: false } }
  })

  await page.goto('/login?next=%2Fdepartments')
  await page.getByLabel('Email').fill('asha@example.invalid')
  await page.getByLabel(/^Password/).fill('wrong password')
  await page.getByRole('button', { name: 'Log in' }).click()
  await expect(
    page.getByRole('alert').filter({ hasText: 'Invalid email or password' }),
  ).toBeVisible()

  await page.getByRole('button', { name: 'Log in' }).click()
  await expect(page).toHaveURL('/departments')
  await expect(page.getByRole('heading', { name: 'Departments' })).toBeVisible()
})

test('login with mustChangePassword → forced change → dashboard', async ({ page, context }) => {
  const api = await mockApi(page, { me: { ...SUPER_ADMIN, mustChangePassword: true } })
  api.on('POST', '/api/auth/login', async () => {
    await startSession(context)
    return { status: 200, body: { mustChangePassword: true } }
  })
  api.on('POST', '/api/auth/change-password', async ({ body }) => {
    const { currentPassword, newPassword } = body as Record<string, string>
    if (currentPassword !== 'temporary-1') {
      // NID-backend's AuthService.changePassword: a 400 with a single message.
      return { status: 400, body: { message: 'Current password is incorrect', statusCode: 400 } }
    }
    if (newPassword === 'server says no') {
      // Its ValidationPipe: a 400 with a list of messages.
      return {
        status: 400,
        body: { message: ['newPassword must be shorter than 73 characters'], statusCode: 400 },
      }
    }
    expect(newPassword).toBe('my own password')
    api.state.me = { ...SUPER_ADMIN, mustChangePassword: false }
    await startSession(context)
    return { status: 200, body: { mustChangePassword: false } }
  })

  await page.goto('/login')
  await page.getByLabel('Email').fill('asha@example.invalid')
  await page.getByLabel(/^Password/).fill('temporary-1')
  await page.getByRole('button', { name: 'Log in' }).click()

  await expect(page).toHaveURL('/change-password')
  await expect(page.getByRole('heading', { name: 'Change password (required)' })).toBeVisible()
  // §3 B: nothing else is reachable until the password is changed.
  await expect(page.getByRole('navigation', { name: 'Main' })).toHaveCount(0)
  await page.goto('/users')
  await expect(page).toHaveURL('/change-password')

  const current = page.getByLabel('Current password')
  const next = page.getByLabel(/^New password/)
  const confirm = page.getByLabel('Confirm new password')

  // Checked on the client before anything is sent.
  await current.fill('temporary-1')
  await next.fill('short')
  await confirm.fill('different')
  await page.getByRole('button', { name: 'Change password' }).click()
  await expect(page.getByText('Use 8 to 72 characters.')).toBeVisible()
  await expect(page.getByText("The passwords don't match.")).toBeVisible()
  expect(api.count('/api/auth/change-password')).toBe(0)

  await current.fill('wrong')
  await next.fill('my own password')
  await confirm.fill('my own password')
  await page.getByRole('button', { name: 'Change password' }).click()
  await expect(page.getByText('Current password is incorrect')).toBeVisible()
  // §3 C: a 400, so no refresh and no retry.
  expect(api.count('/api/auth/refresh')).toBe(0)
  expect(api.count('/api/auth/change-password', 400)).toBe(1)

  // A new password the backend refuses is not a wrong current password.
  await current.fill('temporary-1')
  await next.fill('server says no')
  await confirm.fill('server says no')
  await page.getByRole('button', { name: 'Change password' }).click()
  await expect(page.getByText('newPassword must be shorter than 73 characters')).toBeVisible()
  await expect(page.getByText('Current password is incorrect')).toHaveCount(0)

  await next.fill('my own password')
  await confirm.fill('my own password')
  await page.getByRole('button', { name: 'Change password' }).click()
  await expect(page).toHaveURL('/')
  await expect(page.getByRole('heading', { name: 'Welcome, Asha Rao' })).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible()
})

test('an expired access token mid-session refreshes silently', async ({ page, context }) => {
  await startSession(context)
  const api = await mockApi(page)

  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Welcome, Asha Rao' })).toBeVisible()

  // Fifteen minutes later the access token is gone. Coming back to the tab
  // refetches /auth/me, which gets a 401.
  api.state.accessExpired = true
  await page.evaluate(() =>
    document.dispatchEvent(new Event('visibilitychange', { bubbles: true })),
  )

  await expect.poll(() => api.count('/api/auth/me', 200)).toBeGreaterThanOrEqual(2)
  expect(api.count('/api/auth/me', 401)).toBeGreaterThanOrEqual(1)
  expect(api.count('/api/auth/refresh')).toBe(1)
  await expect(page).toHaveURL('/')
  await expect(page.getByRole('heading', { name: 'Welcome, Asha Rao' })).toBeVisible()
})

test('reopening the CMS after the access token lapsed refreshes before the first call', async ({
  page,
  context,
}) => {
  await startSession(context, Date.now() - 60_000)
  const api = await mockApi(page)
  api.state.accessExpired = true

  await page.goto('/roles')
  await expect(page.getByRole('heading', { name: 'Roles' })).toBeVisible()
  expect(api.count('/api/auth/refresh')).toBe(1)
  // Refreshed ahead of time, so /auth/me never saw a 401.
  expect(api.count('/api/auth/me', 401)).toBe(0)
})

test('a failed refresh → /login?next=', async ({ page, context }) => {
  await startSession(context)
  const api = await mockApi(page)
  api.state.accessExpired = true
  api.state.refreshStatus = 401

  await page.goto('/roles?tab=system')
  await expect(page).toHaveURL('/login?next=%2Froles%3Ftab%3Dsystem')
  await expect(page.getByRole('heading', { name: 'Log in' })).toBeVisible()
  expect(api.count('/api/auth/refresh')).toBe(1)
})

test('log out from the user menu', async ({ page, context }) => {
  await startSession(context)
  const api = await mockApi(page)

  await page.goto('/')
  await page.getByRole('button', { name: 'Account: Asha Rao' }).click()
  await page.getByRole('menuitem', { name: 'Log out' }).click()

  await expect(page).toHaveURL('/login')
  expect(api.count('/api/auth/logout')).toBe(1)
})
