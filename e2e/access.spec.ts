import { expect, test } from '@playwright/test'
import { mockApi, NEWS_EDITOR, startSession } from './mock-api'

// cms-access-and-workflow.md §3 B: menus follow /auth/me, for display only.

test('a user without users.manage doesn’t see Users', async ({ page, context }) => {
  await startSession(context)
  await mockApi(page, { me: NEWS_EDITOR })

  await page.goto('/')
  const nav = page.getByRole('navigation', { name: 'Main' })
  await expect(nav.getByRole('link', { name: 'Dashboard' })).toBeVisible()
  await expect(nav.getByRole('link', { name: 'Departments' })).toBeVisible()
  await expect(nav.getByRole('link', { name: 'Users' })).toHaveCount(0)
  await expect(nav.getByRole('link', { name: 'Roles' })).toHaveCount(0)

  // Typing the address shows a refusal, not the screen and not a redirect.
  await page.goto('/users')
  await expect(page).toHaveURL('/users')
  await expect(page.getByRole('heading', { name: "You don't have permission" })).toBeVisible()
})

// cms-guide.md §10: Menus, Site and Tags each need their own permission.
test('Menus, Site and Tags show only with navigation.manage, site.manage and taxonomies.manage', async ({
  page,
  context,
}) => {
  await startSession(context)
  await mockApi(page, { me: { ...NEWS_EDITOR, permissions: ['navigation.manage'] } })

  await page.goto('/')
  const nav = page.getByRole('navigation', { name: 'Main' })
  await expect(nav.getByRole('link', { name: 'Menus' })).toHaveAttribute('href', '/menus')
  await expect(nav.getByRole('link', { name: 'Site' })).toHaveCount(0)
  await expect(nav.getByRole('link', { name: 'Tags' })).toHaveCount(0)

  await page.goto('/tags')
  await expect(page.getByRole('heading', { name: "You don't have permission" })).toBeVisible()
  await page.goto('/site')
  await expect(page.getByRole('heading', { name: "You don't have permission" })).toBeVisible()
})
