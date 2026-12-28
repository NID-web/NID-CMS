import { expect, test, type Locator, type Page } from '@playwright/test'
import type { components } from '../src/lib/api/schema'
import { editorBackend, editorUrl, fixture, ITEM, URL, type Item } from './editor-mock'

// The hero and sections editor (cms-guide.md §3.5, §3.6, §7.4) on real pages
// from the local backend, against a scripted backend: a static page made of
// list sections, and a programme with blocks.

type ItemRef = components['schemas']['ContentItemRefDto']

const STATIC = fixture<Item>('item-static-news-events.json')

const PAGES: ItemRef[] = [
  {
    id: 1222,
    slug: 'knowledge-management-centre',
    title: 'Knowledge Management Centre',
    contentTypeKey: 'static',
    status: 'PUBLISHED',
    deleted: false,
  },
  {
    id: 1218,
    slug: 'admissions-for-phd-in-design-2027',
    title: 'Admissions for PhD in Design 2027',
    contentTypeKey: 'news',
    status: 'DRAFT',
    deleted: false,
  },
]

const saved = (item: Item) => ({
  status: 200,
  body: { ...item, updatedAt: '2026-12-11T09:00:00.000Z' },
})

async function backend(page: Page, item: Item = ITEM) {
  const b = await editorBackend(page, { item })
  b.api.on('GET', '/api/backend/cms/content-picker', ({ query }) => ({
    status: 200,
    body: PAGES.filter((p) => p.contentTypeKey === query.get('type')),
  }))
  b.onSave(() => saved(item))
  return b
}

const saveButton = (page: Page) => page.getByRole('button', { name: 'Save', exact: true })
const section = (page: Page, n: number) =>
  page.getByRole('listitem', { name: new RegExp(`^Section ${n}:`) })
const block = (s: Locator, n: number, type: string) =>
  s.getByRole('listitem', { name: `Block ${n}: ${type}`, exact: true })

async function pickMedia(page: Page, dialog: string, file: RegExp) {
  const picker = page.getByRole('dialog', { name: dialog })
  await picker.getByRole('button', { name: file }).click()
  await picker.getByRole('button', { name: 'Choose' }).click()
  await expect(picker).toHaveCount(0)
}

async function pickPage(scope: Locator, page: Page, label: string, type: string, title: string) {
  await scope.getByRole('combobox', { name: /^Type/ }).click()
  await page.getByRole('option', { name: type, exact: true }).click()
  await scope.getByRole('combobox', { name: label }).click()
  await page.getByRole('option', { name: title }).click()
}

test('a section with one block of each type is added at the end and saved in order', async ({
  page,
}) => {
  const b = await backend(page, STATIC)
  await page.goto(editorUrl(STATIC))
  // Four list sections: they load folded.
  await expect(section(page, 1).getByRole('button', { name: 'Open section 1' })).toBeVisible()

  await page.getByRole('button', { name: 'Add a section with blocks' }).click()
  const added = section(page, 5)
  await added.getByLabel('Section title', { exact: true }).fill('Visit us')
  const add = added.getByRole('group', { name: 'Add a block to section 5' })
  for (const type of ['Text', 'Image', 'Video', 'Link', 'Page card'])
    await add.getByRole('button', { name: type, exact: true }).click()

  await block(added, 1, 'Text').getByRole('textbox', { name: 'Text' }).fill('Open every weekday.')
  await block(added, 2, 'Image').getByRole('button', { name: 'Choose from images' }).click()
  await pickMedia(page, 'Choose an image', /kiln\.jpg/)
  await block(added, 3, 'Video').getByRole('button', { name: 'Choose from videos' }).click()
  await pickMedia(page, 'Choose a video', /convocation\.mp4/)

  const link = block(added, 4, 'Link')
  await link.getByRole('textbox', { name: 'Label', exact: true }).fill('Tender notice')
  await link.getByRole('button', { name: 'A document' }).click()
  await link.getByRole('button', { name: 'Choose from documents' }).click()
  await pickMedia(page, 'Choose a document', /Tender notice/)

  const card = block(added, 5, 'Page card')
  await pickPage(card, page, 'Page shown as a card', 'News', PAGES[1].title)
  // A draft is marked, not refused.
  await expect(card.getByText(/is draft, so the website doesn’t show it yet/)).toBeVisible()

  await saveButton(page).click()
  await expect(page.getByText('Saved.')).toBeVisible()
  const [body] = b.saves
  expect(body.sections).toHaveLength(5)
  // The page's own sections come back as loaded.
  expect(body.sections[0].structured).toEqual({
    contentTypeKey: 'news',
    mode: 'DYNAMIC',
    filter: { isFeatured: true },
    sort: 'publishedAt:desc',
    resultLimit: 6,
  })
  expect(body.sections[4]).toEqual({
    sectionType: 'SPECIFIC',
    title: 'Visit us',
    titleHi: null,
    isEnabled: true,
    blocks: [
      {
        blockType: 'TEXT',
        text: 'Open every weekday.',
        textHi: null,
        mediaId: null,
        itemId: null,
        url: null,
      },
      { blockType: 'IMAGE', text: null, mediaId: 'img-1', itemId: null, url: null },
      { blockType: 'VIDEO', text: null, mediaId: 'vid-1', itemId: null, url: null },
      {
        blockType: 'LINK',
        text: 'Tender notice',
        textHi: null,
        mediaId: 'doc-1',
        itemId: null,
        url: null,
      },
      { blockType: 'CONTENT_REFERENCE', text: null, mediaId: null, itemId: 1218, url: null },
    ],
  })
})

test('sections and blocks reorder by buttons and by dragging, and remove', async ({ page }) => {
  const b = await backend(page)
  // Both ends of a drag must be on screen: Playwright can't scroll during
  // a native drag, and the About texts are long.
  await page.setViewportSize({ width: 1280, height: 2400 })
  await page.goto(URL)
  const titles = () => b.saves.at(-1)?.sections.map((s) => s.title)

  // Sections, folded: Apply up by its button, then About dragged onto the last place.
  await page.getByRole('button', { name: 'Fold all' }).click()
  await page.getByRole('button', { name: 'Move section 3 up' }).click()
  await expect(section(page, 2)).toHaveAccessibleName('Section 2: Apply')
  await page.getByLabel('Drag section 1').dragTo(section(page, 3))
  await expect(section(page, 3)).toHaveAccessibleName('Section 3: About')

  // Blocks inside About: the image dragged to the top, then the second text moved down.
  const about = section(page, 3)
  await about.getByRole('button', { name: 'Open section 3' }).click()
  // A drag that starts while the section is still opening never begins.
  await expect(about.locator('.MuiCollapse-entered')).toBeVisible()
  await about
    .getByLabel('Drag block 3 of section 3')
    .dragTo(block(about, 1, 'Text').getByRole('heading').first())
  await expect(block(about, 1, 'Image')).toBeVisible()
  await about.getByRole('button', { name: 'Remove block 3 of section 3' }).click()

  // A section removed.
  await page.getByRole('button', { name: 'Remove section 2' }).click()
  await expect(
    page.getByRole('list', { name: 'Sections' }).getByRole('listitem', { name: /^Section/ }),
  ).toHaveCount(2)

  await saveButton(page).click()
  await expect(page.getByText('Saved.')).toBeVisible()
  expect(titles()).toEqual(['Apply', 'About'])
  const [first, second] = ITEM.sections[0].blocks
  expect(b.saves[0].sections[1].blocks).toEqual([
    expect.objectContaining({ blockType: 'IMAGE', mediaId: ITEM.sections[0].blocks[2].media?.id }),
    expect.objectContaining({ blockType: 'TEXT', text: first.text }),
  ])
  expect(b.saves[0].sections[1].blocks?.map((x) => x.text)).not.toContain(second.text)
})

test('switching a section off keeps it, and its blocks, in the save', async ({ page }) => {
  const b = await backend(page)
  await page.goto(URL)
  await page.getByRole('switch', { name: 'Show section 3 on the website' }).uncheck()
  await expect(section(page, 3).getByText('Off', { exact: true })).toBeVisible()
  await saveButton(page).click()
  await expect(page.getByText('Saved.')).toBeVisible()
  expect(b.saves[0].sections[2]).toMatchObject({ title: 'Apply', isEnabled: false })
  expect(b.saves[0].sections[2].blocks).toHaveLength(ITEM.sections[2].blocks.length)
})

test('an untitled section is asked about before saving', async ({ page }) => {
  const b = await backend(page)
  await page.goto(URL)
  await section(page, 3).getByLabel('Section title', { exact: true }).fill('')
  await expect(section(page, 3).getByText('Every section needs a title.')).toBeVisible()
  await saveButton(page).click()
  const dialog = page.getByRole('dialog', { name: 'Save anyway?' })
  await expect(dialog).toContainText('Every section needs a title.')
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(dialog).toHaveCount(0)
  expect(b.saves).toHaveLength(0)

  await saveButton(page).click()
  await dialog.getByRole('button', { name: 'Save anyway' }).click()
  await expect(page.getByText('Saved.')).toBeVisible()
  expect(b.saves[0].sections[2].title).toBeNull()
})

test('an arrow in a link label stops the save; the standfirst is marked', async ({ page }) => {
  const b = await backend(page)
  await page.goto(URL)
  await expect(
    block(section(page, 1), 1, 'Text').getByText('Standfirst', { exact: true }),
  ).toBeVisible()
  await expect(
    block(section(page, 1), 2, 'Text').getByText('Standfirst', { exact: true }),
  ).toHaveCount(0)

  const link = block(section(page, 3), 2, 'Link')
  await link.getByRole('textbox', { name: 'Label', exact: true }).fill('Apply →')
  await saveButton(page).click()
  await expect(
    link.getByText(/contains an arrow\. Arrows are drawn by the site as icons/),
  ).toBeVisible()
  expect(b.saves).toHaveLength(0)
})

test('campuses About: a change in its 5 blocks is warned about and asked before saving', async ({
  page,
}) => {
  const about = ITEM.sections[0]
  const five = Array.from({ length: 5 }, (_, i) => ({
    ...about.blocks[0],
    id: 900 + i,
    text: `Part ${i + 1}`,
  }))
  const campuses: Item = {
    ...ITEM,
    slug: 'campuses',
    sections: [{ ...about, blocks: five }],
  }
  const b = await backend(page, campuses)
  await page.goto(URL)
  await expect(page.getByText(/reads this section’s 5 blocks by position/)).toHaveCount(0)
  await page.getByRole('button', { name: 'Remove block 5 of section 1' }).click()
  await expect(page.getByText(/reads this section’s 5 blocks by position\. With 4/)).toBeVisible()
  await saveButton(page).click()
  await expect(page.getByRole('dialog', { name: 'Save anyway?' })).toContainText('With 4')
  expect(b.saves).toHaveLength(0)
})

test('a list section: hand-picked pages of any type, or a rule', async ({ page }) => {
  const b = await backend(page, STATIC)
  await page.goto(editorUrl(STATIC))
  await page.getByRole('button', { name: 'Add a list section' }).click()
  const list = section(page, 5)
  await list.getByLabel('Section title', { exact: true }).fill('From the archive')
  await list.getByRole('combobox', { name: /^Content type/ }).click()
  await page.getByRole('option', { name: 'News', exact: true }).click()

  // A rule: featured news with a tag, oldest first, at most 3.
  await list.getByRole('checkbox', { name: 'Featured pages only' }).check()
  await list.getByRole('combobox', { name: 'With the tag' }).click()
  await page.getByRole('option').first().click()
  await list.getByRole('combobox', { name: /^Sort/ }).click()
  await page.getByRole('option', { name: 'Oldest first' }).click()
  await list.getByLabel('Show at most').fill('3')

  // Hand-picked instead: a page and a news item; the rule stays in the form, unsent.
  await list.getByRole('button', { name: 'Hand-picked' }).click()
  await pickPage(list, page, 'Add a page', 'Static Page', PAGES[0].title)
  await pickPage(list, page, 'Add a page', 'News', PAGES[1].title)
  await list.getByRole('button', { name: `Move ${PAGES[1].title} up` }).click()

  await saveButton(page).click()
  await expect(page.getByText('Saved.')).toBeVisible()
  expect(b.saves[0].sections[4]).toEqual({
    sectionType: 'STRUCTURED',
    title: 'From the archive',
    titleHi: null,
    isEnabled: true,
    structured: { contentTypeKey: 'news', mode: 'CURATED', itemIds: [1218, 1222], resultLimit: 3 },
  })
})

test('a list section by a rule: featured and/or one tag, a sort and a limit', async ({ page }) => {
  const b = await backend(page, STATIC)
  await page.goto(editorUrl(STATIC))
  await page.getByRole('button', { name: 'Add a list section' }).click()
  const list = section(page, 5)
  await list.getByLabel('Section title', { exact: true }).fill('Featured workshops')
  await list.getByRole('combobox', { name: /^Content type/ }).click()
  await page.getByRole('option', { name: 'News', exact: true }).click()
  await list.getByRole('checkbox', { name: 'Featured pages only' }).check()
  await list.getByRole('combobox', { name: 'With the tag' }).click()
  await page.getByRole('option').first().click()
  await list.getByRole('combobox', { name: /^Sort/ }).click()
  await page.getByRole('option', { name: 'Oldest first' }).click()
  await list.getByLabel('Show at most').fill('201')
  await saveButton(page).click()
  await expect(list.getByText('Must be between 1 and 200')).toBeVisible()
  await list.getByLabel('Show at most').fill('3')
  await saveButton(page).click()
  await expect(page.getByText('Saved.')).toBeVisible()
  expect(b.saves[0].sections[4].structured).toEqual({
    contentTypeKey: 'news',
    mode: 'DYNAMIC',
    filter: { isFeatured: true, taxonomyTermSlug: expect.any(String) },
    sort: 'publishedAt:asc',
    resultLimit: 3,
  })
})

test('the hero: files added, reordered and removed; only mediaIds are sent', async ({ page }) => {
  const b = await backend(page)
  await page.goto(URL)
  const hero = page.getByRole('list', { name: 'Hero files' })
  await expect(page.getByText('Saved as: One banner (STATIC)')).toBeVisible()
  await expect(page.getByText('One banner.')).toBeVisible()

  await page.getByRole('button', { name: 'Add to the slider' }).click()
  await page
    .getByRole('dialog', { name: 'Choose an image or video' })
    .getByRole('tab', { name: 'Videos' })
    .click()
  await pickMedia(page, 'Choose an image or video', /convocation\.mp4/)
  await expect(page.getByText(/A slider of 2/)).toBeVisible()
  await page.getByLabel('Drag hero file 2').dragTo(hero.getByRole('listitem').first())

  await saveButton(page).click()
  await expect(page.getByText('Saved.')).toBeVisible()
  expect(b.saves[0].hero).toEqual({ mediaIds: ['vid-1', ITEM.hero?.media[0].id] })

  // The editor starts again from the saved page (the mock's: one banner); removing it means no hero.
  await page.getByRole('button', { name: 'Remove hero file 1' }).click()
  await expect(page.getByText('No hero.')).toBeVisible()
  await saveButton(page).click()
  await expect.poll(() => b.saves.length).toBe(2)
  expect(b.saves[1].hero).toBeNull()
})

test('without edit, sections and hero are read-only', async ({ page }) => {
  await backend(page, { ...ITEM, can: { ...ITEM.can, edit: false, editHindi: false } })
  await page.goto(URL)
  await expect(section(page, 1)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Add a section with blocks' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: /^Remove section/ })).toHaveCount(0)
  await expect(page.getByLabel(/^Drag/)).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Add to the slider' })).toHaveCount(0)
  await expect(page.getByRole('switch', { name: 'Show section 1 on the website' })).toBeDisabled()
})

test('a person’s summary is named as the role the website shows', async ({ page }) => {
  const person = fixture<Item>('item-person-yaatra-khan.json')
  await editorBackend(page, { item: person })
  await page.goto(editorUrl(person))
  await expect(page.getByLabel('Role shown on website', { exact: true })).toHaveValue(
    person.summary ?? '',
  )
  await expect(page.getByText(/^Faculty and staff: the role under their name/)).toBeVisible()
  await expect(page.getByLabel('Summary', { exact: true })).toHaveCount(0)
})

test('a person’s page marks no standfirst', async ({ page }) => {
  const person = fixture<Item>('item-person-yaatra-khan.json')
  await editorBackend(page, { item: person })
  await page.goto(editorUrl(person))
  await page
    .getByRole('button', { name: 'Open all' })
    .click()
    .catch(() => {})
  await expect(page.getByText('Standfirst', { exact: true })).toHaveCount(0)
})
