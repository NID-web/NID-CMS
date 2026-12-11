import { expect, test, type Page } from '@playwright/test'
import type { components } from '../src/lib/api/schema'
import { EDITOR_NAVIGATION, mockApi, startSession } from './mock-api'

// cms-guide.md §6 (content types, the item list) and §8.1 (the Deleted list).

type Schemas = components['schemas']
type Item = Schemas['CmsContentListItemDto']

const can = (overrides: Partial<Schemas['ContentCanDto']> = {}): Schemas['ContentCanDto'] => ({
  create: true,
  edit: true,
  editHindi: true,
  delete: true,
  approve: true,
  approveHindi: true,
  publishDirectly: true,
  ...overrides,
})

const TYPES: Schemas['CmsContentTypeDto'][] = [
  { key: 'static', displayName: 'Static Page', itemCount: 41, can: can() },
  { key: 'news', displayName: 'News', itemCount: 30, can: can() },
  { key: 'event', displayName: 'Event', itemCount: 0, can: can({ delete: false }) },
]

const WEB = { id: 1, key: 'web', name: 'Web' }
const RTI = { id: 2, key: 'rti', name: 'RTI' }

const STATUSES: Item['status'][] = ['PUBLISHED', 'DRAFT', 'UNPUBLISHED']

const NEWS: Item[] = Array.from({ length: 30 }, (_, i) => ({
  id: 100 + i,
  slug: `news-${i + 1}`,
  title: `News story ${i + 1}`,
  status: STATUSES[i % 3],
  isFeatured: i % 5 === 0,
  publishedAt: i % 3 === 1 ? null : '2026-11-20T09:00:00.000Z',
  department: i % 4 === 0 ? RTI : WEB,
  updatedAt: '2026-12-01T09:00:00.000Z',
  updatedBy: { id: 1, name: 'Asha Rao' },
  canEdit: true,
  canDelete: true,
  hasHindi: false,
}))

const DELETED: Item[] = [
  {
    ...NEWS[0],
    id: 900,
    slug: 'old-news',
    title: 'Old news',
    deletedAt: '2026-12-02T09:00:00.000Z',
  },
]

/** A scripted backend for the list, filtering and paging like the real one. */
async function contentBackend(page: Page) {
  await startSession(page.context())
  const api = await mockApi(page)
  const listQueries: URLSearchParams[] = []
  api.on('GET', '/api/backend/cms/content-types', () => ({ status: 200, body: TYPES }))
  api.on('GET', '/api/backend/cms/departments', () => ({
    status: 200,
    body: [WEB, RTI].map((d, i) => ({ ...d, isActive: true, orderIndex: i, itemCount: 0 })),
  }))
  api.on('GET', '/api/backend/cms/content-items', ({ query }) => {
    listQueries.push(query)
    const type = query.get('type')
    let rows = type === 'news' ? (query.get('deleted') === 'true' ? DELETED : NEWS) : []
    const search = query.get('search')?.toLowerCase()
    if (search) rows = rows.filter((r) => `${r.title} ${r.slug}`.toLowerCase().includes(search))
    const status = query.get('status')
    if (status) rows = rows.filter((r) => r.status === status)
    const department = query.get('departmentId')
    if (department) rows = rows.filter((r) => String(r.department?.id) === department)
    const featured = query.get('isFeatured')
    if (featured) rows = rows.filter((r) => String(r.isFeatured) === featured)
    const pageNo = Number(query.get('page') ?? 1)
    const limit = Number(query.get('limit') ?? 24)
    return {
      status: 200,
      body: {
        items: rows.slice((pageNo - 1) * limit, pageNo * limit),
        pagination: {
          page: pageNo,
          limit,
          total: rows.length,
          totalPages: Math.ceil(rows.length / limit),
        },
      },
    }
  })
  return { api, listQueries, lastQuery: () => listQueries[listQueries.length - 1] }
}

test('the menu and the dashboard list the types the backend returns, in its order', async ({
  page,
}) => {
  await contentBackend(page)
  await page.goto('/')

  const content = page.getByRole('navigation', { name: 'Main' }).getByRole('list', {
    name: 'Content',
  })
  await expect(content.getByRole('link')).toHaveText(['Static Page41', 'News30', 'Event0'])
  await expect(content.getByLabel('30 items')).toBeVisible()

  const cards = page.getByRole('region', { name: 'Content' })
  await expect(cards.getByRole('link', { name: /News/ })).toContainText('30 items')
  await cards.getByRole('link', { name: /Static Page/ }).click()
  await expect(page).toHaveURL('/content/static')
  await expect(page.getByRole('heading', { name: 'Static Page' })).toBeVisible()
  await expect(content.getByRole('link', { name: /Static Page/ })).toHaveClass(/Mui-selected/)
})

test('filters, search and paging live in the URL', async ({ page }) => {
  const { lastQuery, listQueries } = await contentBackend(page)
  await page.goto('/content/news')

  const table = page.getByRole('table', { name: 'News' })
  await expect(table.getByRole('row')).toHaveCount(25) // header + 24, the API's default page
  await expect(page.getByText('1–24 of 30')).toBeVisible()
  const first = table.getByRole('row').nth(1)
  await expect(first.getByRole('link', { name: 'News story 1' })).toBeVisible()
  await expect(first.getByText('Published')).toBeVisible()
  await expect(first.getByText('RTI')).toBeVisible()
  await expect(first.getByRole('img', { name: 'Featured' })).toBeVisible()
  await expect(first.getByText('by Asha Rao')).toBeVisible()
  await expect(first.getByText('20 Nov 2026')).toBeVisible()
  expect(lastQuery().get('sort')).toBe('updatedAt:desc')

  // Page 2.
  await page.getByRole('button', { name: 'Go to page 2' }).click()
  await expect(page).toHaveURL('/content/news?page=2')
  await expect(page.getByText('25–30 of 30')).toBeVisible()

  // A filter goes back to page 1.
  await page.getByLabel('Status').click()
  await page.getByRole('option', { name: 'Draft' }).click()
  await expect(page).toHaveURL('/content/news?status=DRAFT')
  await expect(page.getByText('1–10 of 10')).toBeVisible()

  await page.getByLabel('Sort').click()
  await page.getByRole('option', { name: 'Title A–Z' }).click()
  await expect(page).toHaveURL('/content/news?status=DRAFT&sort=title%3Aasc')
  expect(lastQuery().get('sort')).toBe('title:asc')

  // Search waits for the typing to stop: one request, not one per letter.
  const before = listQueries.length
  await page.getByLabel('Search title or slug').pressSequentially('story 2', { delay: 30 })
  await expect(page).toHaveURL(/search=story\+2/)
  await expect(table.getByRole('row')).toHaveCount(6) // header + drafts 2, 20, 23, 26, 29
  expect(listQueries.length - before).toBe(1)
  expect(lastQuery().get('search')).toBe('story 2')

  // A reload keeps everything.
  await page.reload()
  await expect(page.getByLabel('Search title or slug')).toHaveValue('story 2')
  await expect(page.getByLabel('Status')).toHaveText('Draft')
  await expect(table.getByRole('row')).toHaveCount(6)

  // Back undoes the last navigation, and the search box follows the URL.
  await page.goto('/content/news?search=nothing-like-this')
  await expect(page.getByText('Nothing matches these filters.')).toBeVisible()
  await page.getByRole('button', { name: 'Clear filters' }).click()
  await expect(page).toHaveURL('/content/news')
  await expect(page.getByLabel('Search title or slug')).toHaveValue('')
  await expect(table.getByRole('row')).toHaveCount(25)
})

test('department and featured filters reach the API', async ({ page }) => {
  const { lastQuery } = await contentBackend(page)
  await page.goto('/content/news?department=2&featured=true&limit=48')
  await expect(page.getByText('1–2 of 2')).toBeVisible()
  expect(lastQuery().get('departmentId')).toBe('2')
  expect(lastQuery().get('isFeatured')).toBe('true')
  expect(lastQuery().get('limit')).toBe('48')
  await expect(page.getByLabel('Department')).toHaveText('RTI')
  await expect(page.getByLabel('Featured', { exact: true })).toHaveText('Featured')
})

test('a row opens the item', async ({ page }) => {
  await contentBackend(page)
  await page.goto('/content/news')
  await page.getByRole('row').filter({ hasText: 'News story 3' }).getByText('Unpublished').click()
  await expect(page).toHaveURL('/content/news/102', EDITOR_NAVIGATION)
})

test('the Deleted tab shows only with delete permission', async ({ page }) => {
  const { lastQuery, listQueries } = await contentBackend(page)

  await page.goto('/content/news')
  await page.getByRole('tab', { name: 'Deleted' }).click()
  await expect(page).toHaveURL('/content/news?deleted=true')
  expect(lastQuery().get('deleted')).toBe('true')
  const table = page.getByRole('table', { name: 'Deleted News' })
  await expect(table.getByRole('columnheader', { name: 'Deleted' })).toBeVisible()
  await expect(table.getByText('Old news')).toBeVisible()
  // A deleted item has no edit screen (§6: 404).
  await expect(table.getByRole('link', { name: 'Old news' })).toHaveCount(0)

  // Event's `can.delete` is false: no tab, and a hand-made link shows the live list.
  await page.goto('/content/event?deleted=true')
  await expect(page.getByText('No Event items yet.')).toBeVisible()
  await expect(page.getByRole('tab')).toHaveCount(0)
  expect(listQueries.filter((q) => q.get('type') === 'event' && q.has('deleted'))).toHaveLength(0)
})

test('plain-language empty and error states', async ({ page }) => {
  const { api } = await contentBackend(page)

  await page.goto('/content/workshop')
  await expect(
    page.getByText('There’s no content type “workshop”, or you don’t have access to it.'),
  ).toBeVisible()

  await page.goto('/content/news?page=9')
  await expect(page.getByText('This page is past the end of the list.')).toBeVisible()
  await page.getByRole('button', { name: 'Go to the first page' }).click()
  await expect(page).toHaveURL('/content/news')

  api.on('GET', '/api/backend/cms/content-items', () => ({ status: 500, body: {} }))
  await page.goto('/content/static')
  await expect(
    page.getByText('Something went wrong on the server. Try again in a moment.'),
  ).toBeVisible({ timeout: 15_000 })
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible()
})
