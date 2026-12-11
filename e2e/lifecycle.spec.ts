import { expect, test, type Page } from '@playwright/test'
import type { components } from '../src/lib/api/schema'
import { editorBackend, editorUrl, fixture, type Item } from './editor-mock'
import { EDITOR_NAVIGATION } from './mock-api'

// Creating, publishing, unpublishing, deleting and restoring pages
// (cms-guide.md §8) against a scripted backend, on a real news item from the
// local backend (src/test/fixtures/content).

type Schemas = components['schemas']
type ListItem = Schemas['CmsContentListItemDto']

const NEWS = fixture<Item>('item-news-phd-admissions-2027.json')
const WEB = { id: 1, key: 'web', name: 'Web', isActive: true, orderIndex: 1, itemCount: 600 }
const RTI = { id: 2, key: 'rti', name: 'RTI', isActive: true, orderIndex: 2, itemCount: 3 }

const row = (item: Item, over: Partial<ListItem> = {}): ListItem => ({
  id: item.id,
  slug: item.slug,
  title: item.title,
  status: item.status,
  isFeatured: item.isFeatured,
  publishedAt: item.publishedAt,
  department: item.department,
  updatedAt: item.updatedAt,
  updatedBy: item.updatedBy,
  canEdit: true,
  canDelete: true,
  hasHindi: false,
  ...over,
})

const list = (items: ListItem[]) => ({
  status: 200,
  body: { items, pagination: { page: 1, limit: 24, total: items.length, totalPages: 1 } },
})

const slugify = (title: string) =>
  title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

test('New page: the slug follows the title until typed, and a copy opens as a draft', async ({
  page,
}) => {
  const created: Item = {
    ...NEWS,
    id: 5001,
    title: 'CMS Test admissions',
    slug: 'cms-test-admissions-2027',
    status: 'DRAFT',
    publishedAt: null,
    department: { id: 2, key: 'rti', name: 'RTI' },
  }
  const backend = await editorBackend(page, { item: created })
  const { api } = backend
  api.on('GET', '/api/backend/cms/departments', () => ({ status: 200, body: [WEB, RTI] }))
  api.on('GET', '/api/backend/cms/content-items', () => list([row(NEWS)]))
  const suggested: string[] = []
  api.on('GET', '/api/backend/cms/slug-suggestion', ({ query }) => {
    const title = query.get('title') ?? ''
    suggested.push(title)
    return { status: 200, body: { slug: slugify(title) } }
  })
  api.on('GET', '/api/backend/cms/content-picker', ({ query }) => {
    expect(query.get('type')).toBe('news')
    return {
      status: 200,
      body: [
        {
          id: NEWS.id,
          title: NEWS.title,
          slug: NEWS.slug,
          contentTypeKey: 'news',
          status: 'PUBLISHED',
          deleted: false,
        },
      ],
    }
  })
  const posts: unknown[] = []
  api.on('POST', '/api/backend/cms/content-items', ({ body }) => {
    posts.push(body)
    return { status: 201, body: created }
  })

  await page.goto('/content/news')
  await button(page, 'New page').click()
  const dialog = page.getByRole('dialog', { name: 'New news' })
  const slug = dialog.getByRole('textbox', { name: 'Slug' })
  await expect(dialog.getByText('It can’t be changed after the page is created.')).toBeVisible()

  await dialog.getByRole('textbox', { name: 'Title' }).fill('CMS Test admissions')
  await expect(slug).toHaveValue('cms-test-admissions')
  // Asked once the typing pauses, not on every letter.
  expect(suggested).toEqual(['CMS Test admissions'])

  // Typed by hand, the slug stays put while the title changes.
  await slug.fill('cms-test-admissions-2027')
  await dialog.getByRole('textbox', { name: 'Title' }).fill('CMS Test admissions 2027')
  await page.waitForTimeout(500)
  await expect(slug).toHaveValue('cms-test-admissions-2027')
  expect(suggested).toEqual(['CMS Test admissions'])

  // Two departments: one must be chosen.
  await button(page, 'Create draft').click()
  await expect(dialog.getByText('Choose a department.')).toBeVisible()
  await dialog.getByRole('combobox', { name: 'Department' }).click()
  await page.getByRole('option', { name: 'RTI' }).click()

  await dialog.getByRole('radio', { name: 'A copy of an existing page' }).check()
  await button(page, 'Create draft').click()
  await expect(dialog.getByText('Choose the page to copy.')).toBeVisible()
  await dialog.getByRole('combobox', { name: 'News to copy' }).click()
  await page.getByRole('option', { name: NEWS.title }).click()
  await button(page, 'Create draft').click()
  // The toast lasts 4 s from the moment it is raised, before the navigation that
  // follows, which can take longer than that: so look for it first.
  await expect(page.getByRole('alert').filter({ hasText: 'Draft created.' })).toBeVisible()

  await expect(page).toHaveURL(editorUrl(created), EDITOR_NAVIGATION)
  expect(posts).toEqual([
    {
      type: 'news',
      title: 'CMS Test admissions 2027',
      slug: 'cms-test-admissions-2027',
      departmentId: 2,
      copyFromId: NEWS.id,
    },
  ])
  await expect(page.getByRole('heading', { name: 'CMS Test admissions' })).toBeVisible()
  await expect(page.getByText('Not published yet')).toBeVisible()
})

test('New page: a taken slug comes back under the slug field', async ({ page }) => {
  const { api } = await editorBackend(page, { item: NEWS })
  api.on('GET', '/api/backend/cms/content-items', () => list([]))
  api.on('GET', '/api/backend/cms/slug-suggestion', () => ({
    status: 200,
    body: { slug: 'taken' },
  }))
  api.on('POST', '/api/backend/cms/content-items', () => ({
    status: 400,
    body: { message: ['slug "taken" is used by a deleted page (it can be restored)'] },
  }))
  await page.goto('/content/news')
  await button(page, 'New page').click()
  const dialog = page.getByRole('dialog', { name: 'New news' })
  await dialog.getByRole('textbox', { name: 'Title' }).fill('Taken')
  await expect(dialog.getByRole('textbox', { name: 'Slug' })).toHaveValue('taken')
  // One department: chosen already.
  await expect(dialog.getByRole('combobox', { name: 'Department' })).toHaveText('Web')
  await button(page, 'Create draft').click()
  await expect(
    dialog.getByText('Slug "taken" is used by a deleted page (it can be restored)'),
  ).toBeVisible()
  await expect(page).toHaveURL('/content/news')
})

test('Publish: a 400 marks what is missing and takes the editor there', async ({ page }) => {
  // A new empty news page: never saved with its own fields (§8.2).
  const draft: Item = { ...NEWS, status: 'DRAFT', publishedAt: null, fields: null }
  const { api } = await editorBackend(page, { item: draft })
  let published = 0
  api.on('POST', `/api/backend/cms/content-items/${draft.id}/publish`, () => {
    published++
    return { status: 400, body: { message: ['fields is required for news items'] } }
  })
  await page.goto(editorUrl(draft))
  await expect(page.getByText('Not published yet')).toBeVisible()
  await expect(button(page, 'Unpublish')).toHaveCount(0)

  // It acts on the page as saved: not while there are changes.
  const title = page.getByRole('textbox', { name: 'Title', exact: true })
  await title.fill('Changed')
  await expect(button(page, 'Publish')).toBeDisabled()
  await title.fill(draft.title)
  await expect(button(page, 'Publish')).toBeEnabled()

  await button(page, 'Publish').click()
  const dialog = page.getByRole('dialog', { name: 'Publish this page?' })
  await expect(dialog.getByText('Its published date is set to now.')).toBeVisible()
  await dialog.getByRole('button', { name: 'Publish' }).click()

  expect(published).toBe(1)
  await expect(page.getByText('The page can’t be published yet.', { exact: false })).toBeVisible()
  const body = page.getByRole('textbox', { name: 'Body', exact: true })
  await expect(body).toBeFocused()
  await expect(page.getByText('Required', { exact: true })).toBeVisible()
})

test('Publish and Unpublish start the editor from the page as it now is', async ({ page }) => {
  const draft: Item = { ...NEWS, status: 'DRAFT', publishedAt: null }
  const { api } = await editorBackend(page, { item: draft })
  api.on('POST', `/api/backend/cms/content-items/${draft.id}/publish`, () => ({
    status: 200,
    body: {
      ...draft,
      status: 'PUBLISHED',
      publishedAt: '2026-12-11T10:00:00.000Z',
      updatedAt: '2026-12-11T10:00:00.000Z',
    },
  }))
  api.on('POST', `/api/backend/cms/content-items/${draft.id}/unpublish`, () => ({
    status: 409,
    body: {
      statusCode: 409,
      message:
        'Asha Rao sent a change for this page on 2026-12-11T10:05:00.000Z. It must be approved, rejected or withdrawn first.',
      reason: 'CHANGE_PENDING',
      changeId: 4,
    },
  }))
  await page.goto(editorUrl(draft))
  await button(page, 'Publish').click()
  await page.getByRole('dialog').getByRole('button', { name: 'Publish' }).click()
  await expect(page.getByText('Published. The page is on the website.')).toBeVisible()
  await expect(page.getByText(/^Published 11 Dec 2026/)).toBeVisible()
  await expect(button(page, 'Publish')).toHaveCount(0)

  // §9.3: CHANGE_PENDING is shown in the backend's words.
  await button(page, 'Unpublish').click()
  await page.getByRole('dialog').getByRole('button', { name: 'Unpublish' }).click()
  await expect(
    page.getByText('Asha Rao sent a change for this page on', { exact: false }),
  ).toBeVisible()
})

test('Publish sent for approval (202) says so', async ({ page }) => {
  const draft: Item = {
    ...NEWS,
    status: 'DRAFT',
    can: { ...NEWS.can, approve: false, publishDirectly: false },
  }
  const { api } = await editorBackend(page, { item: draft })
  api.on('POST', `/api/backend/cms/content-items/${draft.id}/publish`, () => ({
    status: 202,
    body: { id: 9, action: 'PUBLISH', status: 'PENDING' },
  }))
  await page.goto(editorUrl(draft))
  await button(page, 'Send for approval').click()
  await page.getByRole('dialog').getByRole('button', { name: 'Send for approval' }).click()
  await expect(
    page.getByText('Sent for approval. The page goes live once an approver approves it.'),
  ).toBeVisible()
})

test('Delete shows where the page is used, then goes to the Deleted tab', async ({ page }) => {
  const { api } = await editorBackend(page, { item: NEWS })
  api.on('GET', `/api/backend/cms/content-items/${NEWS.id}/usage`, () => ({
    status: 200,
    body: {
      menus: [{ menuKey: 'header', menuName: 'Header', asParent: true }],
      pages: [
        {
          item: {
            id: 77,
            slug: 'news-events',
            title: 'News & Events',
            contentTypeKey: 'static',
            status: 'PUBLISHED',
            deleted: false,
          },
          where: 'Section "Latest": hand-picked list',
        },
      ],
    },
  }))
  let deleted = 0
  api.on('DELETE', `/api/backend/cms/content-items/${NEWS.id}`, () => {
    deleted++
    return { status: 204 }
  })
  api.on('GET', '/api/backend/cms/content-items', ({ query }) =>
    list(query.get('deleted') === 'true' ? [row(NEWS, { deletedAt: '2026-12-11T10:00:00Z' })] : []),
  )

  await page.goto(editorUrl(NEWS))
  await button(page, 'Delete').click()
  const dialog = page.getByRole('dialog', { name: 'Delete this page?' })
  await expect(dialog.getByText('restore it from the Deleted tab of News')).toBeVisible()
  await expect(dialog.getByText('It’s used in 1 menu and 1 page.', { exact: false })).toBeVisible()
  await expect(dialog.getByText('Header menu (as a heading with entries under it)')).toBeVisible()
  await expect(dialog.getByRole('link', { name: 'News & Events' })).toHaveAttribute(
    'href',
    '/content/static/77',
  )
  await expect(dialog.getByText(': Section "Latest": hand-picked list')).toBeVisible()
  await dialog.getByRole('button', { name: 'Delete' }).click()

  // The toast lasts 4 s from the moment it is raised, before the navigation that
  // follows, which can take longer than that: so look for it first. The dialog
  // says the same, hence the alert role.
  await expect(
    page.getByRole('alert').filter({ hasText: 'You can restore it from the Deleted tab' }),
  ).toBeVisible()
  expect(deleted).toBe(1)
  await expect(page).toHaveURL('/content/news?deleted=true')
  await expect(page.getByRole('tab', { name: 'Deleted', selected: true })).toBeVisible()
})

test('Restore says a published page comes back unpublished', async ({ page }) => {
  const { api } = await editorBackend(page, { item: NEWS })
  let rows = [row(NEWS, { deletedAt: '2026-12-11T10:00:00Z' })]
  api.on('GET', '/api/backend/cms/content-items', ({ query }) =>
    list(query.get('deleted') === 'true' ? rows : []),
  )
  api.on('POST', `/api/backend/cms/content-items/${NEWS.id}/restore`, () => {
    rows = []
    return { status: 200, body: { ...NEWS, status: 'UNPUBLISHED' } }
  })

  await page.goto('/content/news?deleted=true')
  await page.getByRole('button', { name: `Restore ${NEWS.title}` }).click()
  const dialog = page.getByRole('dialog', { name: 'Restore this page?' })
  await expect(
    dialog.getByText('It comes back unpublished, so someone can check it', { exact: false }),
  ).toBeVisible()
  await dialog.getByRole('button', { name: 'Restore' }).click()

  await expect(
    page.getByText(`“${NEWS.title}” was restored, unpublished. Publish it once it’s checked.`),
  ).toBeVisible()
  await expect(page.getByText('No deleted News items.')).toBeVisible()
})
