import { expect, test, type Page } from '@playwright/test'
import { editorBackend, editorUrl, fixture, ITEM, type Item } from './editor-mock'
import { LIBRARY, media, mediaBackend } from './media-mock'
import { NEWS_EDITOR } from './mock-api'

// A photo's position (PositionDialog, lib/image-frames.ts): saved on the file
// with PATCH /cms/media/:id (media-storage-implementation.md §7), at once and
// apart from the page's own save.

type MediaRef = NonNullable<Item['thumbnail']>

const ref = (m: (typeof LIBRARY)[number]): MediaRef => ({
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

// The programme page with library files as its thumbnail and hero, so the
// popup can load them.
const PAGE: Item = {
  ...ITEM,
  thumbnail: ref(LIBRARY[0]),
  hero: { mode: 'STATIC', media: [ref(LIBRARY[1])] },
}

const saveButton = (page: Page) => page.getByRole('button', { name: 'Save', exact: true })
const titleField = (page: Page) => page.getByRole('textbox', { name: 'Title', exact: true })
const thumbnail = (page: Page) => page.getByRole('group', { name: 'Thumbnail' })
const popup = (page: Page) => page.getByRole('dialog', { name: /^Adjust position/ })
const frame = (page: Page) => popup(page).getByRole('application')

test('dragging the frame and saving sends focalX and focalY, and nothing else', async ({
  page,
}) => {
  const backend = await editorBackend(page, { item: PAGE })
  await page.goto(editorUrl(PAGE))
  await thumbnail(page).getByRole('button', { name: 'Adjust position' }).click()
  await expect(popup(page)).toHaveAccessibleName('Adjust position: Thumbnail')
  // A 16:9 photo in a square card: the frame moves across only.
  await expect(frame(page)).toHaveAccessibleName(/^Card frame/)

  const box = (await frame(page).boundingBox())!
  const photo = (await popup(page).getByTestId('position-photo').boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  // Far past the left edge: the frame stops at it.
  await page.mouse.move(photo.x - 200, box.y + box.height / 2, { steps: 5 })
  await page.mouse.up()
  await expect(popup(page).getByText('Position: 0% across, 50% down.')).toBeVisible()

  await popup(page).getByRole('button', { name: 'Save position' }).click()
  await expect(
    page.getByText('Position saved. It shows on the website within about 10 minutes.'),
  ).toBeVisible()
  await expect(popup(page)).toHaveCount(0)
  expect(backend.patches).toEqual([{ id: 'img-1', body: { focalX: 0, focalY: 0.5 } }])
  expect(backend.saves).toHaveLength(0)
})

test('Cancel sends nothing', async ({ page }) => {
  const backend = await editorBackend(page, { item: PAGE })
  await page.goto(editorUrl(PAGE))
  await thumbnail(page).getByRole('button', { name: 'Adjust position' }).click()
  await popup(page)
    .getByTestId('position-photo')
    .click({ position: { x: 5, y: 5 } })
  await expect(popup(page).getByText(/Position: 0% across/)).toBeVisible()
  await popup(page).getByRole('button', { name: 'Cancel' }).click()
  await expect(popup(page)).toHaveCount(0)
  expect(backend.patches).toHaveLength(0)
})

test('saving a position leaves the page’s unsaved changes alone, and is not one', async ({
  page,
}) => {
  const backend = await editorBackend(page, { item: PAGE })
  await page.goto(editorUrl(PAGE))
  await expect(saveButton(page)).toBeDisabled()

  // No other change: the position doesn't make the page need saving.
  await page
    .getByRole('list', { name: 'Hero files' })
    .getByRole('button', {
      name: 'Adjust position',
    })
    .click()
  await expect(popup(page)).toHaveAccessibleName('Adjust position: Hero')
  await frame(page).press('Shift+ArrowUp')
  await popup(page).getByRole('button', { name: 'Save position' }).click()
  await expect(popup(page)).toHaveCount(0)
  await expect(saveButton(page)).toBeDisabled()

  // With an unsaved title: it stays, and so does the page's Save.
  await titleField(page).fill('Bachelor of Design (edited)')
  await thumbnail(page).getByRole('button', { name: 'Adjust position' }).click()
  await frame(page).press('ArrowRight')
  await popup(page).getByRole('button', { name: 'Save position' }).click()
  await expect(popup(page)).toHaveCount(0)
  await expect(titleField(page)).toHaveValue('Bachelor of Design (edited)')
  await expect(saveButton(page)).toBeEnabled()
  expect(backend.patches.map((p) => p.id)).toEqual(['img-2', 'img-1'])
  expect(backend.saves).toHaveLength(0)
  // The thumbnail now shows the new crop.
  await expect(thumbnail(page).locator('img')).toHaveCSS('object-position', '51% 50%')
})

test('the popup says every page using the photo will change, naming up to 5', async ({ page }) => {
  const backend = await editorBackend(page, { item: PAGE })
  backend.usages.set(
    'img-1',
    Array.from({ length: 7 }, (_, i) => ({
      contentItemId: 100 + i,
      slug: `page-${i + 1}`,
      title: `Page ${i + 1}`,
      status: 'PUBLISHED',
      usedAs: 'THUMBNAIL' as const,
    })),
  )
  await page.goto(editorUrl(PAGE))
  await thumbnail(page).getByRole('button', { name: 'Adjust position' }).click()
  await expect(popup(page).getByText(/belongs to the photo/)).toContainText(
    'Used on 7 pages. They will all change.',
  )
  await expect(
    popup(page).getByText('Page 1, Page 2, Page 3, Page 4, Page 5 and 2 more.'),
  ).toBeVisible()
})

test('without media.upload there is no Adjust position button', async ({ page }) => {
  await editorBackend(page, { item: PAGE, me: NEWS_EDITOR })
  await page.goto(editorUrl(PAGE))
  await expect(thumbnail(page).getByText(PAGE.thumbnail!.altText!)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Adjust position' })).toHaveCount(0)
})

test('keyboard only: open, move 1% and 10%, save', async ({ page }) => {
  const backend = await editorBackend(page, { item: PAGE })
  await page.goto(editorUrl(PAGE))
  const open = thumbnail(page).getByRole('button', { name: 'Adjust position' })
  await open.focus()
  await page.keyboard.press('Enter')
  // The frame has the focus as the popup opens.
  await expect(frame(page)).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Shift+ArrowRight')
  // Up and down do nothing: a square in a 16:9 photo moves across only.
  await page.keyboard.press('ArrowDown')
  await expect(popup(page).getByText('Position: 62% across, 50% down.')).toBeVisible()
  const save = popup(page).getByRole('button', { name: 'Save position' })
  for (let i = 0; i < 12 && !(await save.evaluate((el) => el === document.activeElement)); i++) {
    await page.keyboard.press('Tab')
  }
  await expect(save).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(popup(page)).toHaveCount(0)
  expect(backend.patches).toEqual([{ id: 'img-1', body: { focalX: 0.62, focalY: 0.5 } }])
})

test('a person’s thumbnail is a portrait circle, and their hero says the website doesn’t show it', async ({
  page,
}) => {
  const person = fixture<Item>('item-person-yaatra-khan.json')
  const portrait = { ...media('img-p', 'IMAGE', 'director.jpg'), width: 2421, height: 1614 }
  const backend = await editorBackend(page, {
    item: { ...person, thumbnail: ref(portrait), hero: { mode: 'STATIC', media: [ref(portrait)] } },
  })
  backend.addMedia(portrait)
  await page.goto(editorUrl(person))
  await expect(
    page.getByText('The website doesn’t show this. A person’s photo is the Thumbnail.'),
  ).toBeVisible()
  await expect(
    page.getByRole('list', { name: 'Hero files' }).getByRole('button', { name: 'Adjust position' }),
  ).toHaveCount(0)

  await thumbnail(page).getByRole('button', { name: 'Adjust position' }).click()
  await expect(frame(page)).toHaveAccessibleName(/^Portrait frame/)
  await expect(popup(page).getByRole('button', { name: /Portrait/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
})

test('Media → file details: the same popup with the library’s shapes', async ({ page }) => {
  const backend = await mediaBackend(page)
  await page.goto('/media?file=img-1')
  const panel = page.getByRole('complementary', { name: 'File details' })
  await expect(panel.getByText('Position: the centre')).toBeVisible()
  await panel.getByRole('button', { name: 'Adjust position' }).click()
  const shapes = popup(page).getByRole('group', { name: 'Shapes on the website' })
  await expect(shapes.getByRole('button')).toHaveText([
    'Square',
    'Circle',
    '4:3',
    '16:9Whole photo',
    '2.2:1',
  ])
  // 16:9 on a 16:9 photo: nothing to move.
  await shapes.getByRole('button', { name: /16:9/ }).click()
  await expect(popup(page).getByText('This shape shows the whole photo.')).toBeVisible()
  await shapes.getByRole('button', { name: 'Square' }).click()
  await frame(page).press('Shift+ArrowLeft')
  await popup(page).getByRole('button', { name: 'Save position' }).click()
  await expect(panel.getByText('Position: 40% across, 50% down')).toBeVisible()
  expect(backend.patches).toEqual([{ id: 'img-1', body: { focalX: 0.4, focalY: 0.5 } }])
})

test('an image of unknown size can’t be positioned, and says why', async ({ page }) => {
  const backend = await mediaBackend(page)
  backend.addMedia({ ...media('img-u', 'IMAGE', 'old.jpg'), width: null, height: null })
  await page.goto('/media?file=img-u')
  await page.getByRole('button', { name: 'Adjust position' }).click()
  await expect(
    popup(page).getByText('This image’s size isn’t known, so its position can’t be set.'),
  ).toBeVisible()
  await expect(popup(page).getByRole('button', { name: 'Save position' })).toHaveCount(0)
})
