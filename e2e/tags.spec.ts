import { expect, test, type Page } from '@playwright/test'
import type { components } from '../src/lib/api/schema'
import { mockApi, startSession } from './mock-api'

// /tags (cms-guide.md §10.2 "Tags", §10.1 points 4–5) against a scripted backend.

type Schemas = components['schemas']
type Group = Schemas['CmsManagedTagGroupDto']
type Usage = Schemas['TagUsageDto']

const GROUPS: Group[] = [
  {
    id: 1,
    key: 'person_recognition',
    name: 'Person Recognition',
    nameHi: null,
    tags: [
      { id: 11, name: 'Notable Alumni', nameHi: null, slug: 'notable-alumni', pageCount: 2 },
      { id: 12, name: 'Pride of NID', nameHi: null, slug: 'pride-of-nid', pageCount: 0 },
      { id: 13, name: 'Faculty Stalwart', nameHi: null, slug: 'faculty-stalwart', pageCount: 0 },
    ],
  },
  { id: 2, key: 'event_category', name: 'Event Category', nameHi: null, tags: [] },
]

const USED: Usage = {
  pages: [
    {
      id: 501,
      slug: 'yaatra-khan',
      title: 'Yaatra Khan',
      status: 'PUBLISHED',
      contentTypeKey: 'person',
    },
  ],
  lists: [
    {
      id: 1,
      slug: 'home',
      title: 'Home',
      status: 'PUBLISHED',
      contentTypeKey: 'static',
      sectionTitle: 'Notable alumni',
    },
  ],
}
const UNUSED: Usage = { pages: [], lists: [] }

async function tags(page: Page) {
  await startSession(page.context())
  const api = await mockApi(page)
  const calls: { method: string; path: string; body: unknown }[] = []
  let groups = GROUPS
  api.on('GET', '/api/backend/cms/tag-groups', () => ({ status: 200, body: groups }))
  return {
    api,
    calls,
    setGroups(next: Group[]) {
      groups = next
    },
    /** Answers a change and remembers what was sent. */
    record(method: string, path: string, reply: () => { status: number; body?: unknown }) {
      api.on(method, path, ({ body }) => {
        calls.push({ method, path, body })
        return reply()
      })
    },
  }
}

const panel = (page: Page, name: string) =>
  page
    .getByRole('heading', { name, level: 2 })
    .locator('xpath=ancestor::div[contains(@class, "MuiPaper-root")][1]')

test('a used tag shows where it is used and can’t be deleted', async ({ page }) => {
  const b = await tags(page)
  b.api.on('GET', '/api/backend/cms/tags/11/usage', () => ({ status: 200, body: USED }))
  await page.goto('/tags')
  await page.getByRole('button', { name: 'Delete Notable Alumni' }).click()

  const dialog = page.getByRole('dialog', { name: 'Delete the tag “Notable Alumni”?' })
  await expect(dialog.getByText('This tag is still used, so it can’t be deleted.')).toBeVisible()
  await expect(
    dialog
      .getByRole('list', { name: 'Pages with this tag' })
      .getByRole('link', { name: 'Yaatra Khan' }),
  ).toHaveAttribute('href', '/content/person/501')
  await expect(dialog.getByRole('list', { name: 'Lists that use this tag' })).toContainText(
    'Home: the section “Notable alumni”',
  )
  await expect(dialog.getByRole('button', { name: 'Delete' })).toBeDisabled()
  expect(b.calls).toHaveLength(0)
})

test('the backend’s 409 comes through with the usage it sends', async ({ page }) => {
  const b = await tags(page)
  // The usage looked empty, but someone tagged a page meanwhile.
  b.api.on('GET', '/api/backend/cms/tags/12/usage', () => ({ status: 200, body: UNUSED }))
  b.record('DELETE', '/api/backend/cms/tags/12', () => ({
    status: 409,
    body: {
      statusCode: 409,
      error: 'Conflict',
      message: 'This tag is still used. Remove it from these pages and lists first.',
      usage: { pages: USED.pages, lists: [] },
    },
  }))
  await page.goto('/tags')
  await page.getByRole('button', { name: 'Delete Pride of NID' }).click()
  const dialog = page.getByRole('dialog', { name: 'Delete the tag “Pride of NID”?' })
  await expect(dialog.getByText('No page has this tag and no list uses it.')).toBeVisible()
  await dialog.getByRole('button', { name: 'Delete' }).click()

  await expect(
    dialog.getByText('This tag is still used. Remove it from these pages and lists first.'),
  ).toBeVisible()
  await expect(dialog.getByRole('link', { name: 'Yaatra Khan' })).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Delete' })).toBeDisabled()
  expect(b.calls.map((c) => c.method)).toEqual(['DELETE'])
})

test('an unused tag is deleted; a group can be deleted only when empty', async ({ page }) => {
  const b = await tags(page)
  b.api.on('GET', '/api/backend/cms/tags/13/usage', () => ({ status: 200, body: UNUSED }))
  b.record('DELETE', '/api/backend/cms/tags/13', () => {
    b.setGroups([{ ...GROUPS[0], tags: GROUPS[0].tags.slice(0, 2) }, GROUPS[1]])
    return { status: 204 }
  })
  b.record('DELETE', '/api/backend/cms/tag-groups/2', () => {
    b.setGroups([GROUPS[0]])
    return { status: 204 }
  })
  await page.goto('/tags')

  // §10.1 point 5.
  await expect(
    page.getByRole('button', { name: 'Delete the group Person Recognition' }),
  ).toBeDisabled()
  await page.getByRole('button', { name: 'Delete Faculty Stalwart' }).click()
  const dialog = page.getByRole('dialog', { name: 'Delete the tag “Faculty Stalwart”?' })
  await dialog.getByRole('button', { name: 'Delete' }).click()
  await expect(page.getByText('Tag “Faculty Stalwart” deleted.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Delete Faculty Stalwart' })).toHaveCount(0)

  await page.getByRole('button', { name: 'Delete the group Event Category' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click()
  await expect(page.getByText('Tag group “Event Category” deleted.')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Event Category' })).toHaveCount(0)
})

test('add a tag with a suggested slug that is fixed; rename; reorder with PUT order', async ({
  page,
}) => {
  const b = await tags(page)
  b.record('POST', '/api/backend/cms/tag-groups/2/tags', () => ({ status: 201, body: GROUPS[1] }))
  b.record('PATCH', '/api/backend/cms/tags/12', () => ({ status: 200, body: GROUPS[0] }))
  b.record('PUT', '/api/backend/cms/tag-groups/1/order', () => ({ status: 200, body: GROUPS[0] }))
  await page.goto('/tags')

  await panel(page, 'Event Category').getByRole('button', { name: 'Add tag' }).click()
  const add = page.getByRole('dialog', { name: 'Add a tag to Event Category' })
  await add.getByRole('textbox', { name: 'Name', exact: true }).fill('Workshop Week 2027')
  const slug = add.getByRole('textbox', { name: 'Slug' })
  await expect(slug).toHaveValue('workshop-week-2027')
  await expect(add.getByText(/it can’t be changed after the tag is created/)).toBeVisible()
  await slug.fill('Workshop Week')
  await add.getByRole('button', { name: 'Add tag' }).click()
  await expect(
    add.getByText('Lowercase letters, digits and hyphens', { exact: false }),
  ).toBeVisible()
  await slug.fill('workshop-week')
  await add.getByRole('button', { name: 'Add tag' }).click()
  await expect(add).toHaveCount(0)

  await page.getByRole('button', { name: 'Rename Pride of NID' }).click()
  const rename = page.getByRole('dialog', { name: 'Rename the tag “Pride of NID”' })
  await expect(rename.getByRole('textbox', { name: 'Slug' })).toHaveAttribute('readonly')
  await rename.getByRole('textbox', { name: 'Name', exact: true }).fill('Pride of N.I.D.')
  await rename.getByRole('button', { name: 'Rename' }).click()
  await expect(rename).toHaveCount(0)

  await page.getByRole('button', { name: 'Move Faculty Stalwart up' }).click()
  await expect.poll(() => b.calls.length).toBe(3)
  expect(b.calls).toEqual([
    {
      method: 'POST',
      path: '/api/backend/cms/tag-groups/2/tags',
      body: { name: 'Workshop Week 2027', nameHi: null, slug: 'workshop-week' },
    },
    {
      method: 'PATCH',
      path: '/api/backend/cms/tags/12',
      body: { name: 'Pride of N.I.D.', nameHi: null },
    },
    { method: 'PUT', path: '/api/backend/cms/tag-groups/1/order', body: { tagIds: [11, 13, 12] } },
  ])
})
