import { expect, test } from '@playwright/test'
import { chooseFile, LIBRARY, mediaBackend } from './media-mock'
import { NEWS_EDITOR } from './mock-api'

// media-storage-implementation.md §2 and §7: the library, uploads with their
// required details. The picker's specs are with the item editor's
// (editor.spec.ts), where it is used.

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
