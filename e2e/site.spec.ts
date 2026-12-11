import { expect, test, type Page } from '@playwright/test'
import type { components } from '../src/lib/api/schema'
import { mockApi, startSession } from './mock-api'

// /site (cms-guide.md §10.2 "Site settings, themes, sitewide contacts")
// against a scripted backend.

type Schemas = components['schemas']
type Theme = Schemas['ThemeDto']

const PEACOCK: Theme = {
  id: 3,
  name: 'Peacock',
  isActive: true,
  description: 'Blues and greens',
  colour1: '#005A61',
  colour2: '#005B55',
  colour3: '#185C3E',
  colour4: '#52437B',
  colour5: '#674816',
  motif1: { name: 'peacock', image: null },
  motif2: { name: 'feather', image: null },
  motif3: { name: 'lotus', image: null },
}

async function site(page: Page) {
  await startSession(page.context())
  const api = await mockApi(page)
  const puts: { path: string; body: unknown }[] = []
  api.on('GET', '/api/backend/cms/site-settings', () => ({
    status: 200,
    body: [
      {
        key: 'default_seo_title_suffix',
        group: 'seo',
        valueType: 'STRING',
        value: ' | NID',
        valueHi: null,
      },
      { key: 'home_tiles', group: 'home', valueType: 'JSON', value: { count: 4 } },
    ],
  }))
  api.on('GET', '/api/backend/cms/contact-details', () => ({
    status: 200,
    body: [
      {
        id: 1,
        label: 'Admissions',
        labelHi: 'प्रवेश',
        type: 'EMAIL',
        value: 'admissions@nid.edu',
        orderIndex: 1,
      },
      {
        id: 2,
        label: 'Reception',
        labelHi: null,
        type: 'PHONE',
        value: '+91 79 2662 9500',
        orderIndex: 2,
      },
    ],
  }))
  api.on('GET', '/api/backend/cms/themes', () => ({ status: 200, body: [PEACOCK] }))
  api.on('PUT', '/api/backend/cms/themes/3', ({ body }) => {
    puts.push({ path: 'themes/3', body })
    return { status: 200, body: { ...PEACOCK, ...(body as object), motif1: PEACOCK.motif1 } }
  })
  return { api, puts }
}

test('theme colours must be #RRGGBB: checked before sending, typed or picked, sent in capitals', async ({
  page,
}) => {
  const { api, puts } = await site(page)
  await page.goto('/site')
  await page.getByRole('button', { name: 'Edit Peacock' }).click()
  const dialog = page.getByRole('dialog', { name: 'Edit the theme “Peacock”' })

  const colour2 = dialog.getByRole('textbox', { name: 'Colour 2', exact: true })
  await colour2.fill('#12345')
  await dialog.getByRole('textbox', { name: 'Colour 4', exact: true }).fill('teal')
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(dialog.getByText('A colour like #005A61')).toHaveCount(2)
  expect(puts).toHaveLength(0)

  await colour2.fill('#00aa11')
  // The browser's colour picker fills the box too.
  await dialog.getByLabel('Pick colour 4').fill('#ff8800')
  await expect(dialog.getByRole('textbox', { name: 'Colour 4', exact: true })).toHaveValue(
    '#FF8800',
  )
  await expect(dialog.getByText('A colour like #005A61')).toHaveCount(0)

  // The backend checks again; its message goes under the field it names.
  api.on('PUT', '/api/backend/cms/themes/3', ({ body }) => {
    puts.push({ path: 'themes/3', body })
    return {
      status: 400,
      body: { statusCode: 400, message: ['colour3 must be a colour like #005A61'] },
    }
  })
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(dialog.getByText('colour3 must be a colour like #005A61')).toBeVisible()
  expect(puts[0].body).toMatchObject({ colour2: '#00AA11', colour4: '#FF8800', colour3: '#185C3E' })
})

test('a theme switches on and off, sending the rest unchanged', async ({ page }) => {
  const { puts } = await site(page)
  await page.goto('/site')
  await page.getByRole('switch', { name: 'Peacock on' }).click()
  await expect(page.getByText('“Peacock” is off: the website no longer gets it.')).toBeVisible()
  expect(puts[0].body).toEqual({
    name: 'Peacock',
    description: 'Blues and greens',
    isActive: false,
    colour1: '#005A61',
    colour2: '#005B55',
    colour3: '#185C3E',
    colour4: '#52437B',
    colour5: '#674816',
    motif1: { name: 'peacock' },
    motif2: { name: 'feather' },
    motif3: { name: 'lotus' },
  })
})

test('settings are edited by type; contacts are saved as a whole, with their Hindi', async ({
  page,
}) => {
  const { api } = await site(page)
  const sent: unknown[] = []
  api.on('PUT', '/api/backend/cms/site-settings/home_tiles', ({ body }) => {
    sent.push(body)
    return {
      status: 200,
      body: {
        key: 'home_tiles',
        group: 'home',
        valueType: 'JSON',
        value: (body as { value: unknown }).value,
      },
    }
  })
  api.on('PUT', '/api/backend/cms/contact-details', ({ body }) => {
    sent.push(body)
    return { status: 200, body: [] }
  })
  await page.goto('/site')

  const json = page.getByRole('listitem', { name: 'home_tiles' })
  await json.getByRole('textbox', { name: 'home_tiles' }).fill('{"count": ')
  await json.getByRole('button', { name: 'Save' }).click()
  await expect(json.getByText(/^Not valid JSON/)).toBeVisible()
  await json.getByRole('textbox', { name: 'home_tiles' }).fill('{"count": 6}')
  await json.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByText('“home_tiles” saved. It’s live on the website.')).toBeVisible()
  expect(sent[0]).toEqual({ value: { count: 6 } })

  await page.getByRole('button', { name: 'Move contact 2 up' }).click()
  await page.getByRole('button', { name: 'Save contacts' }).click()
  await expect(
    page.getByText('Sitewide contacts saved. They’re live on the website.'),
  ).toBeVisible()
  expect(sent[1]).toEqual({
    items: [
      { label: 'Reception', labelHi: null, type: 'PHONE', value: '+91 79 2662 9500' },
      { label: 'Admissions', labelHi: 'प्रवेश', type: 'EMAIL', value: 'admissions@nid.edu' },
    ],
  })
})
