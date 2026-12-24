import { expect, test, type Page } from '@playwright/test'
import { editorBackend, editorUrl, ITEM, type Item } from './editor-mock'
import { LIBRARY } from './media-mock'

// "Crop" for a photo already in the library (CropPhotoButton): the crop is
// uploaded as a new file and takes the photo's place in that field only.

const ref = (m: (typeof LIBRARY)[number]): NonNullable<Item['thumbnail']> => ({
  id: m.id,
  url: m.url,
  altText: m.altText ?? null,
  title: m.title ?? null,
  caption: null,
  mimeType: m.mimeType,
  width: m.width ?? null,
  height: m.height ?? null,
  focal: m.focal ?? null,
})

const PAGE: Item = {
  ...ITEM,
  thumbnail: ref(LIBRARY[0]),
  hero: { mode: 'CAROUSEL', media: [ref(LIBRARY[1]), ref(LIBRARY[0])] },
}

const dialog = (page: Page) => page.getByRole('dialog', { name: 'Crop photo' })
const thumbnail = (page: Page) => page.getByRole('group', { name: 'Thumbnail' })
const saveButton = (page: Page) => page.getByRole('button', { name: 'Save', exact: true })

test('cropping the thumbnail uploads a new file with the photo’s details, then saves it', async ({
  page,
}) => {
  const backend = await editorBackend(page, { item: PAGE })
  backend.onSave(() => ({ status: 200, body: PAGE }))
  await page.goto(editorUrl(PAGE))
  await thumbnail(page).getByRole('button', { name: 'Crop', exact: true }).click()
  await dialog(page).getByRole('button', { name: 'Square (people and cards)' }).click()
  await dialog(page).getByRole('button', { name: 'Use crop' }).click()
  await expect(dialog(page).getByText('kiln-crop.jpg')).toBeVisible()
  await expect(dialog(page).getByLabel('Alt text')).toHaveValue('About kiln.jpg')
  // It replaces this photo: there is no other file to choose here.
  await expect(dialog(page).getByText('Choose another file')).toHaveCount(0)
  await dialog(page).getByRole('button', { name: 'Upload' }).click()
  await expect(dialog(page)).toHaveCount(0)

  expect(backend.uploads).toHaveLength(1)
  expect(backend.uploadBuffers[0].toString('latin1')).toContain('filename="kiln-crop.jpg"')
  expect(backend.uploadBuffers[0].toString('latin1')).toContain('About kiln.jpg')
  // The photo itself is untouched, and the page isn't saved until Save.
  expect(backend.patches).toHaveLength(0)
  expect(backend.saves).toHaveLength(0)

  await saveButton(page).click()
  await expect.poll(() => backend.saves.length).toBe(1)
  expect(JSON.stringify(backend.saves[0])).toContain('new-1')
})

test('cropping a hero photo keeps its place in the slider', async ({ page }) => {
  const backend = await editorBackend(page, { item: PAGE })
  backend.onSave(() => ({ status: 200, body: PAGE }))
  await page.goto(editorUrl(PAGE))
  const rows = page.getByRole('list', { name: 'Hero files' }).getByRole('listitem')
  await rows.first().getByRole('button', { name: 'Crop', exact: true }).click()
  // A hero's crop keeps the website's banner shape: no shape to choose, and
  // the phone's view drawn inside it (lib/crop.ts CropLock).
  await expect(dialog(page).getByTestId('crop-lock')).toContainText('Desktop, 2.2 : 1')
  await expect(dialog(page).getByTestId('crop-lock')).toContainText('Phones show only the middle')
  await expect(dialog(page).getByRole('group', { name: 'Shape' })).toHaveCount(0)
  await expect(dialog(page).getByTestId('crop-inner')).toBeVisible()
  const frame = await dialog(page)
    .getByRole('application', { name: /^Crop frame/ })
    .boundingBox()
  expect(frame!.width / frame!.height).toBeCloseTo(2.2, 1)
  await dialog(page).getByRole('button', { name: 'Use crop' }).click()
  await dialog(page).getByRole('button', { name: 'Upload' }).click()
  await expect(page.getByText('Cropped photo added. Save the page to use it.')).toBeVisible()
  await saveButton(page).click()
  await expect.poll(() => backend.saves.length).toBe(1)
  const saved = JSON.stringify(backend.saves[0].hero)
  expect(saved.indexOf('new-1')).toBeGreaterThan(-1)
  expect(saved.indexOf('new-1')).toBeLessThan(saved.indexOf('img-1'))
  expect(saved).not.toContain('img-2')
})

test('Cancel changes nothing, and a photo that can’t be opened says why', async ({ page }) => {
  const backend = await editorBackend(page, { item: PAGE })
  backend.onSave(() => ({ status: 200, body: PAGE }))
  await page.goto(editorUrl(PAGE))
  const crop = thumbnail(page).getByRole('button', { name: 'Crop', exact: true })
  await crop.click()
  await dialog(page).getByRole('button', { name: 'Cancel' }).click()
  await expect(dialog(page)).toHaveCount(0)
  expect(backend.uploads).toHaveLength(0)

  await page.route('**/api/media-file/*', (route) =>
    route.fulfill({
      status: 404,
      contentType: 'application/json',
      body: JSON.stringify({ message: 'This photo’s file is missing.' }),
    }),
  )
  await crop.click()
  await expect(dialog(page).getByText('This photo’s file is missing.')).toBeVisible({
    timeout: 15_000,
  })
  await dialog(page).getByRole('button', { name: 'Cancel' }).click()
  await expect(dialog(page)).toHaveCount(0)
})
