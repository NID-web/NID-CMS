import { expect, test, type Page } from '@playwright/test'
import { editorBackend, editorUrl, fixture, type Item } from './editor-mock'
import { mediaBackend } from './media-mock'
import { noise } from './png'

// The optional crop before an upload (CropStep, lib/crop.ts): made in the
// browser and uploaded as the file, so the backend needs no change
// (media-storage-implementation.md §1).

// Grain, so a crop of it is a smaller file whatever the encoder does.
const PHOTO = noise(600, 400)

const choosePhoto = (page: Page) =>
  page
    .getByRole('dialog')
    .locator('input[type="file"]')
    .first()
    .setInputFiles({ name: 'studio.png', mimeType: 'image/png', buffer: PHOTO })

const uploadDialog = (page: Page) => page.getByRole('dialog', { name: 'Upload a file' })
const cropFrame = (page: Page) => page.getByRole('application', { name: /^Crop frame/ })

async function openUpload(page: Page) {
  await page.goto('/media')
  await page.getByRole('button', { name: 'Upload' }).click()
  await choosePhoto(page)
  await expect(uploadDialog(page).getByText('studio.png')).toBeVisible()
}

/** The file part of a multipart body: its name and its bytes. */
function filePart(body: Buffer) {
  const text = body.toString('latin1')
  const name = /name="file"; filename="([^"]+)"/.exec(text)?.[1]
  const start = text.indexOf('\r\n\r\n', text.indexOf('name="file"')) + 4
  const end = text.indexOf('\r\n--', start)
  return { name, bytes: body.subarray(start, end) }
}

test('a cropped upload sends a smaller file, named -crop, and warns when it’s small', async ({
  page,
}) => {
  const backend = await mediaBackend(page)
  await openUpload(page)
  const dialog = uploadDialog(page)
  await dialog.getByRole('button', { name: 'Crop' }).click()

  await dialog.getByRole('button', { name: 'Square (people and cards)' }).click()
  await expect(dialog.getByRole('img', { name: 'Circle preview at 144 pixels' })).toBeVisible()
  await expect(dialog.getByText('The cropped photo: 400 × 400 px.')).toBeVisible()
  await expect(dialog.getByText('This may look blurry on the website.')).toHaveCount(0)
  // Smaller than 300 × 300: a warning, not a block.
  for (let i = 0; i < 6; i++) await cropFrame(page).press('-')
  await expect(dialog.getByText('This may look blurry on the website.')).toBeVisible()
  for (let i = 0; i < 6; i++) await cropFrame(page).press('+')
  await expect(dialog.getByText('This may look blurry on the website.')).toHaveCount(0)

  await dialog.getByRole('button', { name: 'Use crop' }).click()
  await expect(dialog.getByText('studio-crop.png')).toBeVisible()
  await expect(dialog.getByText(/· cropped/)).toBeVisible()
  await dialog.getByLabel('Alt text').fill('The studio')
  await dialog.getByRole('button', { name: 'Upload' }).click()
  await expect(page.getByText('uploaded.')).toBeVisible()

  const part = filePart(backend.uploadBuffers[0])
  expect(part.name).toBe('studio-crop.png')
  expect(part.bytes.subarray(1, 4).toString('latin1')).toBe('PNG')
  expect(part.bytes.length).toBeLessThan(PHOTO.length)
})

test('“Use the whole photo” sends the original bytes', async ({ page }) => {
  const backend = await mediaBackend(page)
  await openUpload(page)
  const dialog = uploadDialog(page)
  await dialog.getByRole('button', { name: 'Crop' }).click()
  await dialog.getByRole('button', { name: 'Banner 2.2:1' }).click()
  await dialog.getByRole('button', { name: 'Use crop' }).click()
  await expect(dialog.getByText('studio-crop.png')).toBeVisible()
  // Changed my mind: back to the whole photo.
  await dialog.getByRole('button', { name: 'Change the crop' }).click()
  await dialog.getByRole('button', { name: 'Use the whole photo' }).click()
  await expect(dialog.getByText('studio.png')).toBeVisible()
  await dialog.getByLabel('Alt text').fill('The studio')
  await dialog.getByRole('button', { name: 'Upload' }).click()
  await expect(page.getByText('uploaded.')).toBeVisible()

  const part = filePart(backend.uploadBuffers[0])
  expect(part.name).toBe('studio.png')
  expect(part.bytes.equals(PHOTO)).toBe(true)
})

test('keyboard only: crop, then upload', async ({ page }) => {
  const backend = await mediaBackend(page)
  await openUpload(page)
  const dialog = uploadDialog(page)
  await dialog.getByRole('button', { name: 'Crop' }).focus()
  await page.keyboard.press('Enter')
  // The frame has the focus as the step opens.
  await expect(cropFrame(page)).toBeFocused()
  await page.keyboard.press('-')
  await page.keyboard.press('-')
  await page.keyboard.press('Shift+ArrowLeft')
  await expect(dialog.getByText('The cropped photo: 544 × 363 px.')).toBeVisible()

  const tabTo = async (name: string) => {
    const target = dialog.getByRole('button', { name, exact: true })
    for (
      let i = 0;
      i < 15 && !(await target.evaluate((el) => el === document.activeElement));
      i++
    ) {
      await page.keyboard.press('Tab')
    }
    await expect(target).toBeFocused()
  }
  await tabTo('Use crop')
  await page.keyboard.press('Enter')
  await expect(dialog.getByText('studio-crop.png')).toBeVisible()
  // Alt text takes the focus back in the form.
  await expect(dialog.getByLabel('Alt text')).toBeFocused()
  await page.keyboard.type('The studio')
  await tabTo('Upload')
  await page.keyboard.press('Enter')
  await expect(page.getByText('uploaded.')).toBeVisible()
  expect(filePart(backend.uploadBuffers[0]).name).toBe('studio-crop.png')
})

test('from a person’s thumbnail the crop starts as a square, with the circle preview', async ({
  page,
}) => {
  const person = fixture<Item>('item-person-yaatra-khan.json')
  await editorBackend(page, { item: person })
  await page.goto(editorUrl(person))
  await page
    .getByRole('group', { name: 'Thumbnail' })
    .getByRole('button', { name: 'Change' })
    .click()
  await page.getByRole('dialog').getByRole('button', { name: 'Upload' }).click()
  await choosePhoto(page)
  const dialog = page.getByRole('dialog', { name: 'Upload an image' })
  await dialog.getByRole('button', { name: 'Crop' }).click()
  await expect(dialog.getByRole('button', { name: 'Square (people and cards)' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await expect(dialog.getByRole('img', { name: 'Circle preview at 144 pixels' })).toBeVisible()
})

test('a GIF has no crop', async ({ page }) => {
  await mediaBackend(page)
  await page.goto('/media')
  await page.getByRole('button', { name: 'Upload' }).click()
  await page
    .getByRole('dialog')
    .locator('input[type="file"]')
    .first()
    .setInputFiles({ name: 'spin.gif', mimeType: 'image/gif', buffer: Buffer.from('GIF89a') })
  await expect(uploadDialog(page).getByText('spin.gif')).toBeVisible()
  await expect(uploadDialog(page).getByRole('button', { name: 'Crop' })).toHaveCount(0)
})
