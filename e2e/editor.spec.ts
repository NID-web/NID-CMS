import { expect, test, type Page } from '@playwright/test'
import { chooseFile } from './media-mock'
import { CAN, editorBackend, editorUrl, fixture, ITEM, URL, type Item } from './editor-mock'
import { NEWS_EDITOR } from './mock-api'

// The item editor (cms-guide.md §7) on a real programme page from the local
// backend (src/test/fixtures/content), against a scripted backend.

const saveButton = (page: Page) => page.getByRole('button', { name: 'Save', exact: true })
const titleField = (page: Page) => page.getByRole('textbox', { name: 'Title', exact: true })

test('Save waits for a change, sends the whole page, and starts again from what was saved', async ({
  page,
}) => {
  const backend = await editorBackend(page)
  backend.onSave((body) => ({
    status: 200,
    body: {
      ...ITEM,
      title: body.title,
      updatedAt: '2026-12-11T09:00:00.000Z',
      updatedBy: { id: 1, name: 'Asha Rao' },
    },
  }))
  await page.goto(URL)
  await expect(page.getByRole('heading', { name: ITEM.title })).toBeVisible()
  await expect(saveButton(page)).toBeDisabled()

  await titleField(page).fill('Bachelor of Design')
  await expect(saveButton(page)).toBeEnabled()
  await saveButton(page).click()

  await expect(page.getByText('Saved.')).toBeVisible()
  expect(backend.saves).toHaveLength(1)
  const [body] = backend.saves
  expect(body.title).toBe('Bachelor of Design')
  expect(body.expectedUpdatedAt).toBe(ITEM.updatedAt)
  // Everything else as loaded.
  expect(body.sections).toHaveLength(ITEM.sections.length)
  expect(body.hero).toEqual({ mediaIds: ITEM.hero?.media.map((m) => m.id) })
  expect(body.facts.map((f) => f.value)).toEqual(ITEM.facts.map((f) => f.value))
  await expect(page.getByText('Saved by Asha Rao')).toBeVisible()
  await expect(saveButton(page)).toBeDisabled()
})

test('the rich-text toolbar writes what x-website renders: a numbered list as <ol><li>', async ({
  page,
}) => {
  const backend = await editorBackend(page)
  backend.onSave(() => ({ status: 200, body: { ...ITEM, updatedAt: '2026-12-11T09:00:00.000Z' } }))
  await page.goto(URL)
  const toolbar = page.getByRole('group', { name: 'Eligibility: formatting' })
  await expect(toolbar.getByRole('button')).toHaveText(['', '', '', ''])
  await expect(toolbar.getByRole('button', { name: 'Numbered list' })).toBeVisible()
  await expect(toolbar.getByRole('button', { name: /link/i })).toHaveCount(0)

  const eligibility = page.getByRole('textbox', { name: 'Eligibility' })
  await eligibility.click()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.type('Pass 10+2')
  await toolbar.getByRole('button', { name: 'Numbered list' }).click()
  await page.keyboard.press('End')
  await page.keyboard.press('Enter')
  await page.keyboard.type('Qualify in the DAT')
  await saveButton(page).click()

  await expect(page.getByText('Saved.')).toBeVisible()
  expect(backend.saves[0].fields?.eligibility).toBe(
    '<ol><li>Pass 10+2</li><li>Qualify in the DAT</li></ol>',
  )
})

test('a text with extra blank lines opens in the rich editor, and is sent back as loaded until edited', async ({
  page,
}) => {
  // Four bios opened as HTML for two blank lines between paragraphs (24 Dec 2026).
  const loaded = 'Pass 10+2\n\n\n\nQualify in the DAT\t\t'
  const item: Item = { ...ITEM, fields: { ...ITEM.fields, eligibility: loaded } }
  const backend = await editorBackend(page, { item })
  backend.onSave(() => ({ status: 200, body: { ...item, updatedAt: '2026-12-11T09:00:00.000Z' } }))
  await page.goto(editorUrl(item))
  await expect(page.getByRole('group', { name: 'Eligibility: formatting' })).toBeVisible()
  await expect(page.getByRole('textbox', { name: 'Eligibility (HTML)' })).toHaveCount(0)

  await titleField(page).fill('Bachelor of Design')
  await saveButton(page).click()
  await expect(page.getByText('Saved.')).toBeVisible()
  expect(backend.saves[0].fields?.eligibility).toBe(loaded)

  const eligibility = page.getByRole('textbox', { name: 'Eligibility' })
  await eligibility.click()
  await page.keyboard.press('ControlOrMeta+End')
  await page.keyboard.type(' (2027)')
  await saveButton(page).click()
  await expect.poll(() => backend.saves.length).toBe(2)
  expect(backend.saves[1].fields?.eligibility).toBe('Pass 10+2\n\nQualify in the DAT (2027)')
})

test('a heading that runs into a list opens in the rich editor, and is sent back as loaded until edited', async ({
  page,
}) => {
  // Outreach Programmes opened as HTML for this (25 Dec 2026).
  const loaded = '<strong>1) RESEARCH</strong><ul><li>Record</li><li>Map</li></ul>'
  const item: Item = { ...ITEM, fields: { ...ITEM.fields, eligibility: loaded } }
  const backend = await editorBackend(page, { item })
  backend.onSave(() => ({ status: 200, body: { ...item, updatedAt: '2026-12-11T09:00:00.000Z' } }))
  await page.goto(editorUrl(item))
  await expect(page.getByRole('group', { name: 'Eligibility: formatting' })).toBeVisible()
  await expect(page.getByRole('textbox', { name: 'Eligibility (HTML)' })).toHaveCount(0)

  await titleField(page).fill('Bachelor of Design')
  await saveButton(page).click()
  await expect(page.getByText('Saved.')).toBeVisible()
  expect(backend.saves[0].fields?.eligibility).toBe(loaded)
})

test('409 CONTENT_CHANGED says who saved and when, and Reload loads their version', async ({
  page,
}) => {
  const backend = await editorBackend(page)
  backend.onSave(() => ({
    status: 409,
    body: {
      statusCode: 409,
      error: 'Conflict',
      message:
        'This page was changed by Ravi Kumar at 2026-12-11T05:30:00.000Z. Reload it to see their changes.',
      reason: 'CONTENT_CHANGED',
      updatedAt: '2026-12-11T05:30:00.000Z',
      updatedBy: { id: 2, name: 'Ravi Kumar' },
    },
  }))
  await page.goto(URL)
  await page.getByLabel('Duration', { exact: true }).fill('4 years, full time')
  await saveButton(page).click()

  const alert = page
    .getByRole('alert')
    .filter({ hasText: 'This page was changed by Ravi Kumar at' })
  await expect(alert).toContainText('Reload to see their changes.')
  // The form keeps what was typed until the editor chooses to reload.
  await expect(page.getByLabel('Duration', { exact: true })).toHaveValue('4 years, full time')

  backend.setItem({
    ...ITEM,
    title: 'Bachelor of Design (B.Des.), revised',
    updatedAt: '2026-12-11T05:30:00.000Z',
    updatedBy: { id: 2, name: 'Ravi Kumar' },
  })
  await alert.getByRole('button', { name: 'Reload' }).click()
  await expect(titleField(page)).toHaveValue('Bachelor of Design (B.Des.), revised')
  await expect(page.getByLabel('Duration', { exact: true })).toHaveValue('4 years')
  await expect(alert).toHaveCount(0)
})

test('400: each message goes to its field, the rest are listed on top', async ({ page }) => {
  const backend = await editorBackend(page)
  backend.onSave(() => ({
    status: 400,
    body: {
      statusCode: 400,
      error: 'Bad Request',
      message: [
        'fields.duration must be text of at most 100 characters',
        'facts[1].value is required',
        'links.disciplines[0]: item 13 not found',
        'sections[0].blocks[0].text is required',
      ],
    },
  }))
  await page.goto(URL)
  await page.getByLabel('Duration', { exact: true }).fill('4 years')
  await page.getByLabel('Duration', { exact: true }).fill('Four years')
  await saveButton(page).click()

  const top = page.getByRole('alert').filter({ hasText: 'The page wasn’t saved' })
  await expect(top).toContainText('Check the fields marked below')
  await expect(top).not.toContainText('fields.duration')
  // A section's message goes to its block, like any field's.
  const firstBlock = page
    .getByRole('list', { name: 'Blocks of section 1' })
    .getByRole('listitem')
    .first()
  await expect(firstBlock.getByText('Required')).toBeVisible()
  await expect(page.getByText('Must be text of at most 100 characters')).toBeVisible()
  await expect(page.getByText('Item 13 not found')).toBeVisible()
  const facts = page.getByRole('list', { name: 'Facts' }).getByRole('listitem')
  await expect(facts.nth(1).getByText('Required')).toBeVisible()
})

test('the CMS’s own checks stop a save before it is sent', async ({ page }) => {
  const backend = await editorBackend(page)
  backend.onSave(() => ({ status: 200, body: ITEM }))
  await page.goto(URL)
  await titleField(page).fill('')
  await saveButton(page).click()
  await expect(page.getByText('Required').first()).toBeVisible()
  expect(backend.saves).toHaveLength(0)
})

test('without edit the page is shown read-only', async ({ page }) => {
  await editorBackend(page, { item: { ...ITEM, can: { ...CAN, edit: false, editHindi: false } } })
  await page.goto(URL)
  await expect(page.getByText('You can view this page but not change it.')).toBeVisible()
  await expect(saveButton(page)).toHaveCount(0)
  await expect(titleField(page)).toHaveAttribute('readonly', '')
  await expect(page.getByRole('button', { name: 'Add a fact' })).toHaveCount(0)
})

test('leaving with unsaved changes asks first', async ({ page }) => {
  await editorBackend(page)
  await page.goto(URL)
  await page.getByLabel('Summary', { exact: true }).fill('A changed summary')
  await page.getByRole('link', { name: 'Back to the list' }).click()
  const dialog = page.getByRole('dialog', { name: 'Leave without saving?' })
  await expect(dialog).toBeVisible()
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(page).toHaveURL(URL)
  await expect(page.getByLabel('Summary', { exact: true })).toHaveValue('A changed summary')
})

test('a fourth featured news item is refused, in the old CMS’s words', async ({ page }) => {
  // CLAUDE.md editor rules: at most 3 featured news items (lib/featured.ts).
  const news = fixture<Item>('item-news-phd-admissions-2027.json')
  const backend = await editorBackend(page, { item: news })
  const live = (id: number) => ({
    id,
    slug: `news-${id}`,
    title: `News ${id}`,
    status: 'PUBLISHED',
    isFeatured: true,
    updatedAt: '2026-12-01T00:00:00.000Z',
    canEdit: true,
    hasHindi: false,
    canDelete: true,
  })
  let featured = [live(1), live(2), live(3)]
  let asked: URLSearchParams | null = null
  backend.api.on('GET', '/api/backend/cms/content-items', ({ query }) => {
    asked = query
    return {
      status: 200,
      body: {
        items: featured,
        pagination: { page: 1, limit: 100, total: featured.length, totalPages: 1 },
      },
    }
  })
  backend.onSave((body) => ({
    status: 200,
    body: { ...news, isFeatured: body.isFeatured, updatedAt: '2026-12-11T09:00:00.000Z' },
  }))

  await page.goto(editorUrl(news))
  await page.getByLabel('Featured', { exact: true }).check()
  await saveButton(page).click()
  await expect(
    page.getByText('3 news items are already featured. Unfeature one first.'),
  ).toBeVisible()
  expect(backend.saves).toHaveLength(0)
  expect(asked!.get('type')).toBe('news')
  expect(asked!.get('isFeatured')).toBe('true')
  expect(asked!.get('status')).toBe('PUBLISHED')

  // One unfeatured elsewhere: there's room.
  featured = featured.slice(1)
  await saveButton(page).click()
  await expect(page.getByText('Saved.')).toBeVisible()
  expect(backend.saves.map((b) => b.isFeatured)).toEqual([true])
})

test('a linked page that isn’t published is marked, not refused', async ({ page }) => {
  const draft = {
    id: 99,
    slug: 'draft-discipline',
    title: 'A draft discipline',
    contentTypeKey: 'discipline',
    status: 'DRAFT' as const,
    deleted: false,
  }
  const disciplines = [...(ITEM.links.disciplines as unknown[]), draft]
  await editorBackend(page, { item: { ...ITEM, links: { ...ITEM.links, disciplines } } })
  await page.goto(URL)
  const row = page
    .getByRole('list', { name: 'Disciplines' })
    .getByRole('listitem')
    .filter({ hasText: draft.title })
  await expect(row.getByText('Draft', { exact: true })).toBeVisible()
})

// The MediaPicker's specs, from /dev/media-picker, now on the field that uses it.
test.describe('the thumbnail’s media picker', () => {
  const thumbnail = (page: Page) => page.getByRole('group', { name: 'Thumbnail' })

  test('asks for images only, offers no other type, and returns the one chosen', async ({
    page,
  }) => {
    const { lastListQuery } = await editorBackend(page)
    await page.goto(URL)
    await thumbnail(page).getByRole('button', { name: 'Change' }).click()
    const picker = page.getByRole('dialog', { name: 'Choose an image' })
    await expect(picker.getByRole('list', { name: 'Images' }).getByRole('listitem')).toHaveCount(2)
    expect(lastListQuery().get('type')).toBe('IMAGE')
    await expect(picker.getByRole('tab')).toHaveCount(0)

    await expect(picker.getByRole('button', { name: 'Choose' })).toBeDisabled()
    await picker.getByRole('button', { name: /campus\.jpg/ }).click()
    await picker.getByRole('button', { name: 'Choose' }).click()
    await expect(picker).toHaveCount(0)
    await expect(thumbnail(page).getByText('About campus.jpg')).toBeVisible()
    await expect(saveButton(page)).toBeEnabled()
  })

  test('uploads in place, only the kinds it takes, and uses the new file', async ({ page }) => {
    const { uploads } = await editorBackend(page)
    await page.goto(URL)
    await thumbnail(page).getByRole('button', { name: 'Change' }).click()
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
    await expect(thumbnail(page).getByText('A new kiln')).toBeVisible()
    expect(uploads).toHaveLength(1)
  })

  test('without media.upload there is no Upload button', async ({ page }) => {
    await editorBackend(page, { me: NEWS_EDITOR })
    await page.goto(URL)
    await thumbnail(page).getByRole('button', { name: 'Change' }).click()
    const picker = page.getByRole('dialog', { name: 'Choose an image' })
    await expect(picker.getByRole('listitem')).toHaveCount(2)
    await expect(picker.getByRole('button', { name: 'Upload' })).toHaveCount(0)
  })

  test('Remove clears it', async ({ page }) => {
    const backend = await editorBackend(page)
    backend.onSave(() => ({
      status: 200,
      body: { ...ITEM, thumbnail: null, updatedAt: '2026-12-11T09:00:00.000Z' },
    }))
    await page.goto(URL)
    await thumbnail(page).getByRole('button', { name: 'Remove' }).click()
    await saveButton(page).click()
    await expect(page.getByText('Saved.')).toBeVisible()
    expect(backend.saves[0].thumbnailMediaId).toBeNull()
  })
})

// Hindi (cms-guide.md §11): a Hindi box under each English text; each person
// changes only the language their role allows (§11.1 point 4).
test.describe('Hindi', () => {
  const HINDI_ONLY = { ...CAN, edit: false, editHindi: true }
  const ENGLISH_ONLY = { ...CAN, edit: true, editHindi: false }
  const withHindi: Item = {
    ...ITEM,
    titleHi: 'डिज़ाइन स्नातक (बी.डेस.)',
    hindi: { ...ITEM.hindi, hasTranslation: true },
  }
  const hindiBox = (page: Page, label: string) =>
    page.getByRole('textbox', { name: `${label} · हिन्दी`, exact: true })

  test('empty Hindi boxes are folded away until opened; Hindi with text shows', async ({
    page,
  }) => {
    await editorBackend(page, { item: withHindi })
    await page.goto(URL)
    await expect(hindiBox(page, 'Title')).toHaveValue(withHindi.titleHi as string)
    await expect(hindiBox(page, 'Summary')).toHaveCount(0)
    await page.getByRole('button', { name: 'हिन्दी for Summary' }).click()
    await expect(hindiBox(page, 'Summary')).toBeVisible()
    await expect(hindiBox(page, 'Summary')).toHaveAttribute('lang', 'hi')
  })

  test('a Hindi-only editor sees the English read-only and saves Hindi only', async ({ page }) => {
    const backend = await editorBackend(page, { item: { ...withHindi, can: HINDI_ONLY } })
    backend.onSave(() => ({
      status: 200,
      body: { ...withHindi, can: HINDI_ONLY, updatedAt: '2026-12-11T09:00:00.000Z' },
    }))
    await page.goto(URL)
    await expect(page.getByText('You can change this page’s Hindi text only.')).toBeVisible()
    await expect(titleField(page)).toHaveAttribute('readonly', '')
    await expect(page.getByRole('button', { name: 'Add a fact' })).toHaveCount(0)
    await expect(page.getByRole('group', { name: 'Thumbnail' }).getByRole('button')).toHaveCount(0)
    // Every Hindi box is open: translating is all this user does here.
    await expect(hindiBox(page, 'Duration')).toBeVisible()
    await expect(hindiBox(page, 'Eligibility')).toBeVisible()

    await hindiBox(page, 'Summary').fill('अहमदाबाद परिसर में चार वर्ष का कार्यक्रम।')
    await page.getByRole('list', { name: 'Facts' }).getByLabel('Label · हिन्दी').first().fill('अवधि')
    await saveButton(page).click()
    await expect(page.getByText('Saved.')).toBeVisible()

    const [body] = backend.saves
    expect(body.summaryHi).toBe('अहमदाबाद परिसर में चार वर्ष का कार्यक्रम।')
    expect(body.facts[0].labelHi).toBe('अवधि')
    expect(body.summary).toBe(ITEM.summary)
    expect(body.title).toBe(ITEM.title)
    expect(body.titleHi).toBe(withHindi.titleHi)
  })

  test('an English-only editor sees the Hindi read-only', async ({ page }) => {
    await editorBackend(page, { item: { ...withHindi, can: ENGLISH_ONLY } })
    await page.goto(URL)
    await expect(page.getByText('You can change the English only.')).toBeVisible()
    await expect(titleField(page)).not.toHaveAttribute('readonly', '')
    await expect(hindiBox(page, 'Title')).toHaveAttribute('readonly', '')
    // No way to start Hindi that isn't there.
    await expect(page.getByRole('button', { name: /^हिन्दी for/ })).toHaveCount(0)
  })

  test('403: the backend’s message shows', async ({ page }) => {
    const backend = await editorBackend(page, { item: { ...withHindi, can: HINDI_ONLY } })
    const message =
      'You can only change the Hindi text of this page. Your role does not include English.'
    backend.onSave(() => ({
      status: 403,
      body: { statusCode: 403, error: 'Forbidden', message },
    }))
    await page.goto(URL)
    await hindiBox(page, 'Summary').fill('सारांश')
    await saveButton(page).click()
    await expect(
      page.getByRole('alert').filter({ hasText: 'The page wasn’t saved' }),
    ).toContainText(message)
  })
})
