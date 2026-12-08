import { expect, test } from '@playwright/test'
import { mockApi } from './mock-api'

// cms-access-and-workflow.md §3 D.

test('a valid invite link sets the password', async ({ page }) => {
  const api = await mockApi(page)
  api.on('POST', '/api/auth/link-info', ({ body }) => {
    expect(body).toEqual({ token: 'valid-token' })
    return {
      status: 200,
      body: {
        purpose: 'INVITE',
        name: 'Ravi Kumar',
        email: 'ravi@example.invalid',
        expiresAt: '2026-12-09T00:00:00.000Z',
      },
    }
  })
  api.on('POST', '/api/auth/set-password', ({ body }) => {
    expect(body).toEqual({ token: 'valid-token', newPassword: 'a long new password' })
    return { status: 204 }
  })

  // §3 D: the backend's links carry the token after #.
  await page.goto('/set-password#token=valid-token')
  await expect(
    page.getByText('Hello Ravi Kumar (ravi@example.invalid), set your password.'),
  ).toBeVisible()
  // The token is out of the address bar (fragment included) as soon as it has been read.
  await expect(page).toHaveURL('/set-password')

  await page.getByLabel(/^New password/).fill('a long new password')
  await page.getByLabel('Confirm new password').fill('a long new password')
  await page.getByRole('button', { name: 'Set password' }).click()

  await expect(page.getByRole('heading', { name: 'Password set' })).toBeVisible()
  await page.getByRole('link', { name: 'Go to login' }).click()
  await expect(page).toHaveURL('/login')
})

test('an older link with ?token= still works', async ({ page }) => {
  const api = await mockApi(page)
  api.on('POST', '/api/auth/link-info', ({ body }) => {
    expect(body).toEqual({ token: 'query-token' })
    return {
      status: 200,
      body: {
        purpose: 'RESET',
        name: 'Ravi Kumar',
        email: 'ravi@example.invalid',
        expiresAt: '2026-12-09T00:00:00.000Z',
      },
    }
  })

  await page.goto('/set-password?token=query-token')
  await expect(page.getByRole('heading', { name: 'Reset your password' })).toBeVisible()
  await expect(page).toHaveURL('/set-password')
})

test('an expired or used link', async ({ page }) => {
  const api = await mockApi(page)
  api.on('POST', '/api/auth/link-info', () => ({
    status: 400,
    body: { message: 'Link expired or already used' },
  }))

  await page.goto('/set-password#token=old-token')
  await expect(
    page.getByRole('alert').filter({
      hasText: 'This link has expired or was already used. Ask your admin for a new one.',
    }),
  ).toBeVisible()
  await expect(page.getByLabel(/^New password/)).toHaveCount(0)
})

test('an unknown link', async ({ page }) => {
  const api = await mockApi(page)
  api.on('POST', '/api/auth/link-info', () => ({
    status: 404,
    body: { message: 'Link not found' },
  }))

  await page.goto('/set-password#token=made-up')
  await expect(page.getByRole('alert').filter({ hasText: 'This link is not valid.' })).toBeVisible()
})

test('a link without a token', async ({ page }) => {
  const api = await mockApi(page)
  await page.goto('/set-password')
  await expect(page.getByRole('alert').filter({ hasText: 'This link is not valid.' })).toBeVisible()
  expect(api.count('/api/auth/link-info')).toBe(0)
})
