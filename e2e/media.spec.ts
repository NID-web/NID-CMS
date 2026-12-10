import { expect, test, type Page } from '@playwright/test'
import type { components } from '../src/lib/api/schema'
import { mockApi, NEWS_EDITOR, startSession, SUPER_ADMIN } from './mock-api'

// media-storage-implementation.md §2 and §7: the library, uploads with their
// required details, and the picker the editor will use.

type Media = components['schemas']['MediaDto']
type MediaDetail = components['schemas']['MediaDetailDto']

const ONE_PIXEL_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
)

function media(id: string, mediaType: Media['mediaType'], name: string): Media {
  return {
    id,
    url: `http://media.invalid/${name}`,
    mediaType,
    mimeType:
      mediaType === 'IMAGE'
        ? 'image/jpeg'
        : mediaType === 'VIDEO'
          ? 'video/mp4'
          : 'application/pdf',
    originalFilename: name,
    fileSizeBytes: 120_000,
    width: mediaType === 'IMAGE' ? 1600 : null,
    height: mediaType === 'IMAGE' ? 900 : null,
    title: null,
    altText: mediaType === 'DOCUMENT' ? null : `About ${name}`,
    caption: null,
    credit: null,
    focal: null,
    uploadedBy: { id: 1, name: 'Asha Rao' },
    createdAt: '2026-12-01T09:00:00.000Z',
    updatedAt: '2026-12-01T09:00:00.000Z',
  }
}

const LIBRARY: Media[] = [
  media('img-1', 'IMAGE', 'kiln.jpg'),
  media('img-2', 'IMAGE', 'campus.jpg'),
  media('vid-1', 'VIDEO', 'convocation.mp4'),
  { ...media('doc-1', 'DOCUMENT', 'tender.pdf'), title: 'Tender notice' },
]

/** A scripted /cms/media that filters like the real one. */
async function mediaBackend(page: Page, me = SUPER_ADMIN) {
  await startSession(page.context())
  const api = await mockApi(page, { me })
  const library = [...LIBRARY]
  const listQueries: URLSearchParams[] = []
  const uploads: string[] = []
  const usages = new Map<string, MediaDetail['usages']>()

  api.on('GET', '/api/backend/cms/media', ({ query }) => {
    listQueries.push(query)
    let rows = library
    const type = query.get('type')
    if (type) rows = rows.filter((m) => m.mediaType === type)
    const search = query.get('search')?.toLowerCase()
    if (search) {
      rows = rows.filter((m) =>
        [m.originalFilename, m.title, m.altText].some((v) => v?.toLowerCase().includes(search)),
      )
    }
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
  for (const item of LIBRARY) {
    api.on('GET', `/api/backend/cms/media/${item.id}`, () => {
      const current = library.find((m) => m.id === item.id)
      return current
        ? { status: 200, body: { ...current, usages: usages.get(item.id) ?? [], themes: [] } }
        : { status: 404, body: { message: 'Media file not found.' } }
    })
  }
  api.on('POST', '/api/backend/cms/media', ({ raw }) => {
    uploads.push(raw ?? '')
    const created = { ...media('new-1', 'IMAGE', 'upload.png'), altText: 'A new kiln' }
    library.unshift(created)
    api.on('GET', '/api/backend/cms/media/new-1', () => ({
      status: 200,
      body: { ...created, usages: [], themes: [] },
    }))
    return { status: 201, body: created }
  })

  return {
    api,
    uploads,
    usages,
    lastListQuery: () => listQueries[listQueries.length - 1],
  }
}

const chooseFile = (page: Page, name = 'upload.png', mimeType = 'image/png') =>
  page
    .getByRole('dialog')
    .locator('input[type="file"]')
    .first()
    .setInputFiles({ name, mimeType, buffer: ONE_PIXEL_PNG })

test('an image can’t be uploaded without alt text; with it, it goes up and opens', async ({
  page,
}) => {
  const { api, uploads } = await mediaBackend(page)
  await page.goto('/media')
  await expect(page.getByRole('list', { name: 'Media library' }).getByRole('listitem')).toHaveCount(
    4,
  )

  await page.getByRole('button', { name: 'Upload' }).click()
  await chooseFile(page)
  const dialog = page.getByRole('dialog', { name: 'Upload a file' })
  await expect(dialog.getByText('upload.png')).toBeVisible()

  await dialog.getByRole('button', { name: 'Upload' }).click()
  await expect(dialog.getByText('Describe what the image shows.')).toBeVisible()
  expect(api.count('/api/backend/cms/media')).toBe(1) // the list only, no POST

  await dialog.getByLabel('Alt text').fill('A new kiln')
  await expect(dialog.getByText('Describe what the image shows.')).toHaveCount(0)
  await dialog.getByLabel('Credit').fill('Photo: NID')
  await dialog.getByRole('button', { name: 'Upload' }).click()

  await expect(page.getByText('“upload.png” uploaded.')).toBeVisible()
  await expect(dialog).toHaveCount(0)
  expect(uploads).toHaveLength(1)
  expect(uploads[0]).toContain('name="altText"')
  expect(uploads[0]).toContain('A new kiln')
  expect(uploads[0]).toContain('Photo: NID')
  expect(uploads[0]).not.toContain('name="title"')
  // The new file opens in the details panel, and the URL can be shared.
  await expect(page).toHaveURL(/[?&]file=new-1/)
  await expect(page.getByRole('complementary', { name: 'File details' })).toContainText(
    'upload.png',
  )
})

test('the backend’s refusal of an upload shows, and the details stay to try again', async ({
  page,
}) => {
  const { api } = await mediaBackend(page)
  api.on('POST', '/api/backend/cms/media', () => ({
    status: 413,
    body: { message: 'File too large', error: 'Payload Too Large', statusCode: 413 },
  }))
  await page.goto('/media')
  await page.getByRole('button', { name: 'Upload' }).click()
  await chooseFile(page)
  const dialog = page.getByRole('dialog', { name: 'Upload a file' })
  await dialog.getByLabel('Alt text').fill('A new kiln')
  await dialog.getByRole('button', { name: 'Upload' }).click()

  await expect(dialog.getByText('File too large')).toBeVisible()
  await expect(dialog.getByLabel('Alt text')).toHaveValue('A new kiln')
})

test('files the library won’t take are refused before uploading', async ({ page }) => {
  const { api } = await mediaBackend(page)
  await page.goto('/media')
  await page.getByRole('button', { name: 'Upload' }).click()
  await chooseFile(page, 'logo.svg', 'image/svg+xml')
  await expect(page.getByRole('dialog').getByText(/SVG files aren’t accepted/)).toBeVisible()
  expect(api.state.calls.filter((c) => c.method === 'POST')).toHaveLength(0)
})

test('a PDF needs a title, not alt text', async ({ page }) => {
  const { uploads } = await mediaBackend(page)
  await page.goto('/media')
  await page.getByRole('button', { name: 'Upload' }).click()
  await chooseFile(page, 'hostel_tender.pdf', 'application/pdf')
  const dialog = page.getByRole('dialog', { name: 'Upload a file' })
  await expect(dialog.getByLabel('Alt text')).toHaveCount(0)
  // Suggested from the file name, and required.
  await expect(dialog.getByLabel('Title')).toHaveValue('hostel tender')
  await dialog.getByLabel('Title').fill('')
  await dialog.getByRole('button', { name: 'Upload' }).click()
  await expect(dialog.getByText(/Give the document a title/)).toBeVisible()
  expect(uploads).toHaveLength(0)
})

test('search and type filters live in the URL', async ({ page }) => {
  const { lastListQuery } = await mediaBackend(page)
  await page.goto('/media')
  const grid = page.getByRole('list', { name: 'Media library' })

  await page.getByRole('combobox', { name: 'Type' }).click()
  await page.getByRole('option', { name: 'Videos' }).click()
  await expect(page).toHaveURL('/media?type=VIDEO')
  await expect(grid.getByRole('listitem')).toHaveCount(1)
  expect(lastListQuery().get('type')).toBe('VIDEO')

  await page.goto('/media')
  await page.getByLabel('Search the media library').fill('kiln')
  await expect(page).toHaveURL('/media?search=kiln')
  await expect(grid.getByRole('listitem')).toHaveCount(1)
  await page.reload()
  await expect(page.getByLabel('Search the media library')).toHaveValue('kiln')
})

test('a used file: the delete dialog says where, and the backend’s refusal comes through', async ({
  page,
}) => {
  const { api, usages } = await mediaBackend(page)
  usages.set('img-1', [
    {
      contentItemId: 8,
      slug: 'ceramics-studio',
      title: 'Ceramics Studio',
      status: 'UNPUBLISHED',
      usedAs: 'HERO',
    },
  ])
  api.on('DELETE', '/api/backend/cms/media/img-1', () => ({
    status: 409,
    body: {
      message: 'This file is still used by 1 page.',
      usages: usages.get('img-1'),
      themes: [],
    },
  }))
  await page.goto('/media?file=img-1')

  const panel = page.getByRole('complementary', { name: 'File details' })
  await expect(panel.getByText('Ceramics Studio')).toBeVisible()
  await expect(panel.getByText('Hero · Unpublished · ceramics-studio')).toBeVisible()

  await panel.getByRole('button', { name: 'Delete file' }).click()
  const dialog = page.getByRole('dialog', { name: 'Delete this file?' })
  await expect(dialog.getByText(/is used in one place/)).toBeVisible()
  await dialog.getByRole('button', { name: 'Delete' }).click()
  await expect(dialog.getByText('This file is still used by 1 page.')).toBeVisible()
  await expect(dialog.getByText('Ceramics Studio')).toBeVisible()
})

test('an unused file is deleted and its panel closes', async ({ page }) => {
  const { api } = await mediaBackend(page)
  api.on('DELETE', '/api/backend/cms/media/img-2', () => ({ status: 204 }))
  await page.goto('/media?file=img-2')
  const panel = page.getByRole('complementary', { name: 'File details' })
  await expect(panel.getByText('Not used on any page.')).toBeVisible()
  await panel.getByRole('button', { name: 'Delete file' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click()
  await expect(page.getByText('“campus.jpg” deleted.')).toBeVisible()
  await expect(page).toHaveURL('/media')
  await expect(panel).toHaveCount(0)
})

test('editing a caption sends only what changed', async ({ page }) => {
  const { api } = await mediaBackend(page)
  const patches: unknown[] = []
  api.on('PATCH', '/api/backend/cms/media/img-1', ({ body }) => {
    patches.push(body)
    return { status: 200, body: { ...LIBRARY[0], caption: 'Firing day' } }
  })
  await page.goto('/media?file=img-1')
  const panel = page.getByRole('complementary', { name: 'File details' })
  await panel.getByLabel('Caption').fill('Firing day')
  await panel.getByRole('button', { name: 'Save details' }).click()
  await expect(page.getByText('Details saved.')).toBeVisible()
  expect(patches).toEqual([{ caption: 'Firing day' }])
})

test('without media.upload or media.delete the library is read-only', async ({ page }) => {
  await mediaBackend(page, NEWS_EDITOR)
  await page.goto('/media?file=img-1')
  const panel = page.getByRole('complementary', { name: 'File details' })
  await expect(panel.getByText('About kiln.jpg')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Upload' })).toHaveCount(0)
  await expect(panel.getByRole('textbox')).toHaveCount(0)
  await expect(panel.getByRole('button', { name: 'Delete file' })).toHaveCount(0)
})

test.describe('the picker', () => {
  test('“images only” asks for images and offers no other type', async ({ page }) => {
    const { lastListQuery } = await mediaBackend(page)
    await page.goto('/dev/media-picker')
    await page.getByRole('button', { name: 'Pick images', exact: true }).click()
    const picker = page.getByRole('dialog', { name: 'Choose an image' })
    await expect(picker.getByRole('list', { name: 'Images' }).getByRole('listitem')).toHaveCount(2)
    expect(lastListQuery().get('type')).toBe('IMAGE')
    await expect(picker.getByRole('tab')).toHaveCount(0)
  })

  test('“images and videos” has a tab for each', async ({ page }) => {
    const { lastListQuery } = await mediaBackend(page)
    await page.goto('/dev/media-picker')
    await page.getByRole('button', { name: 'Pick images and videos' }).click()
    const picker = page.getByRole('dialog', { name: 'Choose an image or video' })
    await expect(picker.getByRole('tab')).toHaveText(['Images', 'Videos'])
    await expect(picker.getByRole('listitem')).toHaveCount(2)

    await picker.getByRole('tab', { name: 'Videos' }).click()
    await expect(picker.getByRole('list', { name: 'Videos' }).getByRole('listitem')).toHaveCount(1)
    expect(lastListQuery().get('type')).toBe('VIDEO')
    await expect(picker.getByText('tender.pdf')).toHaveCount(0)
  })

  test('“documents only” searches documents and returns the one chosen', async ({ page }) => {
    const { lastListQuery } = await mediaBackend(page)
    await page.goto('/dev/media-picker')
    await page.getByRole('button', { name: 'Pick documents' }).click()
    const picker = page.getByRole('dialog', { name: 'Choose a document' })
    await picker.getByLabel('Search the media library').fill('tender')
    await expect.poll(() => lastListQuery().get('search')).toBe('tender')
    expect(lastListQuery().get('type')).toBe('DOCUMENT')

    await expect(picker.getByRole('button', { name: 'Choose' })).toBeDisabled()
    await picker.getByRole('button', { name: /Tender notice/ }).click()
    await picker.getByRole('button', { name: 'Choose' }).click()
    await expect(picker).toHaveCount(0)
    await expect(page.getByText('Chosen: Tender notice')).toBeVisible()
  })

  test('uploads in place, only the kinds it takes, and returns the new file', async ({ page }) => {
    const { uploads } = await mediaBackend(page)
    await page.goto('/dev/media-picker')
    await page.getByRole('button', { name: 'Pick images', exact: true }).click()
    const picker = page.getByRole('dialog', { name: 'Choose an image' })
    await picker.getByRole('button', { name: 'Upload' }).click()
    await expect(page.getByRole('dialog', { name: 'Upload an image' })).toBeVisible()
    await expect(page.getByRole('dialog').locator('input[type="file"]').first()).toHaveAttribute(
      'accept',
      'image/jpeg,image/png,image/webp,image/gif',
    )

    await chooseFile(page, 'notice.pdf', 'application/pdf')
    await expect(page.getByText('This field takes images only.')).toBeVisible()

    await chooseFile(page)
    await page.getByRole('dialog').getByLabel('Alt text').fill('A new kiln')
    await page.getByRole('dialog').getByRole('button', { name: 'Upload' }).click()
    await expect(page.getByText('Chosen: upload.png')).toBeVisible()
    expect(uploads).toHaveLength(1)
  })

  test('without media.upload there is no Upload button', async ({ page }) => {
    await mediaBackend(page, NEWS_EDITOR)
    await page.goto('/dev/media-picker')
    await page.getByRole('button', { name: 'Pick images', exact: true }).click()
    const picker = page.getByRole('dialog', { name: 'Choose an image' })
    await expect(picker.getByRole('listitem')).toHaveCount(2)
    await expect(picker.getByRole('button', { name: 'Upload' })).toHaveCount(0)
  })
})
