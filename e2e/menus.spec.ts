import { expect, test, type Page } from '@playwright/test'
import type { components } from '../src/lib/api/schema'
import { mockApi, startSession } from './mock-api'

// The menu editor (cms-guide.md §10.2 "Menus") against a scripted backend:
// the tree, the two-level limit, the flat footer, and saving with revision.

type Schemas = components['schemas']
type Item = Schemas['CmsMenuItemDto']
type Menu = Schemas['CmsMenuDto']
type SaveMenu = Schemas['SaveMenuDto']

const item = (
  id: number,
  title: string,
  children: Item[] = [],
  over: Partial<Item> = {},
): Item => ({
  contentItemId: id,
  title,
  slug: title.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
  contentTypeKey: 'static',
  status: 'PUBLISHED',
  deleted: false,
  visible: true,
  children,
  ...over,
})

const HEADER: Menu = {
  key: 'header',
  name: 'Header',
  revision: 'rev-1',
  items: [
    item(1, 'About', [item(2, 'Campuses'), item(3, 'Leadership')]),
    item(4, 'Programmes'),
    item(5, 'Admissions', [item(6, 'Fees')]),
    item(7, 'Archive', [], { status: 'DRAFT' }),
  ],
}

const FOOTER: Menu = {
  key: 'footer',
  name: 'Footer',
  revision: 'foot-1',
  items: [
    item(20, 'Right To Information'),
    item(21, 'Tenders'),
    item(22, 'Old notice', [], { deleted: true }),
  ],
}

async function menus(page: Page) {
  await startSession(page.context())
  const api = await mockApi(page)
  const saves: SaveMenu[] = []
  const served: Record<string, Menu> = { header: HEADER, footer: FOOTER }
  api.on('GET', '/api/backend/cms/menus', () => ({
    status: 200,
    body: [
      { key: 'header', name: 'Header', itemCount: 7 },
      { key: 'footer', name: 'Footer', itemCount: 3 },
    ],
  }))
  for (const key of ['header', 'footer']) {
    api.on('GET', `/api/backend/cms/menus/${key}`, () => ({ status: 200, body: served[key] }))
  }
  return {
    api,
    saves,
    serve(key: string, menu: Menu) {
      served[key] = menu
    },
    onSave(key: string, reply: (body: SaveMenu) => { status: number; body?: unknown }) {
      api.on('PUT', `/api/backend/cms/menus/${key}`, ({ body }) => {
        saves.push(body as SaveMenu)
        return reply(body as SaveMenu)
      })
    },
  }
}

const list = (page: Page) => page.getByRole('list', { name: 'Header items' })
const under = (page: Page, title: string) => page.getByRole('list', { name: `Under ${title}` })
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

/** The menu as read off the screen: top items, and the pages under each. */
async function tree(page: Page, menu = 'Header') {
  return page.getByRole('list', { name: `${menu} items` }).evaluate((root) =>
    [...root.children]
      .filter((el) => el.getAttribute('role') === 'listitem')
      .map((el) => {
        const sub = el.querySelector('[role="list"]')
        const kids = sub ? [...sub.children].map((c) => c.getAttribute('aria-label')) : []
        const name = el.getAttribute('aria-label')
        return kids.length ? [name, kids] : name
      }),
  )
}

test('indent and outdent within two levels, then save the whole tree with its revision', async ({
  page,
}) => {
  const b = await menus(page)
  b.onSave('header', () => ({
    status: 200,
    body: { ...HEADER, revision: 'rev-2', items: HEADER.items },
  }))
  await page.goto('/menus')
  await expect(page).toHaveURL('/menus/header')
  await expect(list(page)).toBeVisible()
  await expect
    .poll(() => tree(page))
    .toEqual([
      ['About', ['Campuses', 'Leadership']],
      'Programmes',
      ['Admissions', ['Fees']],
      'Archive',
    ])
  // A page that isn't live is marked (§10.2).
  await expect(list(page).getByRole('listitem', { name: 'Archive' })).toContainText(
    'Not live · Draft',
  )

  // §10.1 point 3: at most two levels.
  await expect(button(page, 'Indent About')).toBeDisabled() // nothing above it
  await expect(button(page, 'Indent Admissions')).toBeDisabled() // its pages would be a third level
  await expect(button(page, 'Indent Campuses')).toHaveCount(0) // already on the second level
  await page.getByRole('button', { name: 'Indent Admissions' }).locator('..').hover()
  await expect(page.getByRole('tooltip')).toHaveText(
    'It has pages under it: menus have at most two levels.',
  )

  await button(page, 'Indent Programmes').click()
  await expect
    .poll(() => tree(page))
    .toEqual([
      ['About', ['Campuses', 'Leadership', 'Programmes']],
      ['Admissions', ['Fees']],
      'Archive',
    ])
  await expect(under(page, 'About').getByRole('listitem', { name: 'Programmes' })).toBeVisible()

  // Out from under About: it becomes the next top item, and the pages below it follow it.
  await button(page, 'Outdent Leadership').click()
  await expect
    .poll(() => tree(page))
    .toEqual([
      ['About', ['Campuses']],
      ['Leadership', ['Programmes']],
      ['Admissions', ['Fees']],
      'Archive',
    ])
  await button(page, 'Outdent Programmes').click()
  await button(page, 'Hide Archive').click()
  await expect
    .poll(() => tree(page))
    .toEqual([
      ['About', ['Campuses']],
      'Leadership',
      'Programmes',
      ['Admissions', ['Fees']],
      'Archive',
    ])

  await button(page, 'Save').click()
  await expect(page.getByText('Header saved. It’s live on the website.')).toBeVisible()
  expect(b.saves).toEqual([
    {
      revision: 'rev-1',
      items: [
        { contentItemId: 1, visible: true, children: [{ contentItemId: 2, visible: true }] },
        { contentItemId: 3, visible: true, children: [] },
        { contentItemId: 4, visible: true, children: [] },
        { contentItemId: 5, visible: true, children: [{ contentItemId: 6, visible: true }] },
        { contentItemId: 7, visible: false, children: [] },
      ],
    },
  ])
})

test('the footer stays flat; a deleted page is marked and the 400 names it', async ({ page }) => {
  const b = await menus(page)
  b.onSave('footer', () => ({
    status: 400,
    body: {
      statusCode: 400,
      error: 'Bad Request',
      message: ['items[2]: page 22 is deleted; remove it from the menu'],
    },
  }))
  await page.goto('/menus/footer')
  await expect(page.getByRole('list', { name: 'Footer items' })).toBeVisible()
  await expect(page.getByText('The footer has one level.')).toBeVisible()
  // §10.1 point 3: no indenting in the footer.
  await expect(page.getByRole('button', { name: /^Indent / })).toHaveCount(0)
  await expect(
    page.getByRole('listitem', { name: 'Old notice' }).getByText('Deleted', { exact: true }),
  ).toBeVisible()

  await button(page, 'Move Tenders up').click()
  await expect
    .poll(() => tree(page, 'Footer'))
    .toEqual(['Tenders', 'Right To Information', 'Old notice'])
  await button(page, 'Save').click()
  const alert = page.getByRole('alert').filter({ hasText: 'The menu wasn’t saved' })
  await expect(alert).toContainText('“Old notice”: page 22 is deleted; remove it from the menu')

  await button(page, 'Remove Old notice').click()
  b.onSave('footer', () => ({ status: 200, body: { ...FOOTER, revision: 'foot-2' } }))
  await button(page, 'Save').click()
  await expect(page.getByText('Footer saved. It’s live on the website.')).toBeVisible()
  expect(b.saves[1].items.map((i) => i.contentItemId)).toEqual([21, 20])
})

test('409 MENU_CHANGED: says so in the backend’s words, and Reload shows the menu as it is now', async ({
  page,
}) => {
  const b = await menus(page)
  b.onSave('header', () => ({
    status: 409,
    body: {
      statusCode: 409,
      error: 'Conflict',
      message: 'Someone else changed this menu. Reload it.',
      reason: 'MENU_CHANGED',
    },
  }))
  await page.goto('/menus/header')
  await button(page, 'Indent Programmes').click()
  await button(page, 'Save').click()
  const alert = page
    .getByRole('alert')
    .filter({ hasText: 'Someone else changed this menu. Reload it.' })
  await expect(alert).toBeVisible()
  expect(b.saves[0].revision).toBe('rev-1')

  // Someone else had moved Archive to the top.
  b.serve('header', {
    ...HEADER,
    revision: 'rev-9',
    items: [HEADER.items[3], ...HEADER.items.slice(0, 3)],
  })
  await alert.getByRole('button', { name: 'Reload' }).click()
  await expect(alert).toHaveCount(0)
  await expect
    .poll(() => tree(page))
    .toEqual([
      'Archive',
      ['About', ['Campuses', 'Leadership']],
      'Programmes',
      ['Admissions', ['Fees']],
    ])
  await expect(button(page, 'Save')).toBeDisabled()

  // The next save carries the new revision.
  b.onSave('header', () => ({ status: 200, body: { ...HEADER, revision: 'rev-10' } }))
  await button(page, 'Hide Programmes').click()
  await button(page, 'Save').click()
  await expect(page.getByText('Header saved. It’s live on the website.')).toBeVisible()
  expect(b.saves[1].revision).toBe('rev-9')
})

test('add a page from the content picker; it shows its title and whether it is live', async ({
  page,
}) => {
  const b = await menus(page)
  b.api.on('GET', '/api/backend/cms/content-types', () => ({
    status: 200,
    body: [{ key: 'static', displayName: 'Static Page', itemCount: 90, can: {} }],
  }))
  b.api.on('GET', '/api/backend/cms/content-picker', () => ({
    status: 200,
    body: [
      {
        id: 99,
        slug: 'cms-test',
        title: 'CMS Test page',
        contentTypeKey: 'static',
        status: 'DRAFT',
        deleted: false,
      },
    ],
  }))
  await page.goto('/menus/header')
  await page.getByRole('combobox', { name: 'Page' }).click()
  await page.getByRole('option', { name: 'CMS Test page' }).click()
  const added = list(page).getByRole('listitem', { name: 'CMS Test page' })
  await expect(added).toContainText('Not live · Draft')
  await expect(added.getByRole('link', { name: 'CMS Test page' })).toHaveAttribute(
    'href',
    '/content/static/99',
  )
  await expect(button(page, 'Save')).toBeEnabled()

  // Leaving with the page unsaved asks first.
  await page.getByRole('tab', { name: 'Footer' }).click()
  await expect(page.getByRole('dialog', { name: 'Leave without saving?' })).toBeVisible()
})

test('a page with pages under it can be in a menu only once: said before sending', async ({
  page,
}) => {
  const b = await menus(page)
  // §10.2 "Checks": the parent is stored as a page, so it must be unambiguous.
  b.serve('header', {
    ...HEADER,
    items: [...HEADER.items, item(8, 'More', [item(1, 'About')])],
  })
  b.onSave('header', () => ({ status: 200, body: HEADER }))
  await page.goto('/menus/header')
  await button(page, 'Hide Programmes').click()
  await button(page, 'Save').click()
  const alert = page.getByRole('alert').filter({ hasText: 'The menu wasn’t saved' })
  await expect(alert).toContainText(
    '“About” has pages under it, so it can be in this menu only once; it is there 2 times.',
  )
  expect(b.saves).toHaveLength(0)
})
