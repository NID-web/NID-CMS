import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Page } from '@playwright/test'
import type { components } from '../src/lib/api/schema'
import { mediaBackend } from './media-mock'
import { SUPER_ADMIN } from './mock-api'

// A scripted backend for the item editor (cms-guide.md §7), serving real
// pages from the local backend (src/test/fixtures/content).

type Schemas = components['schemas']
export type Item = Schemas['CmsContentItemDto']
export type SaveBody = Schemas['SaveCmsContentItemDto']
type Form = Schemas['ContentFormDto']

export const fixture = <T>(name: string): T =>
  JSON.parse(readFileSync(join(process.cwd(), 'src/test/fixtures/content', name), 'utf8')) as T

export const ITEM = fixture<Item>('item-programme-bachelor-of-design.json')
const TAGS = fixture<Schemas['CmsTagGroupDto'][]>('tags.json')
export const URL = `/content/programme/${ITEM.id}`
export const ITEM_PATH = `/api/backend/cms/content-items/${ITEM.id}`

export const CAN: Schemas['ContentCanDto'] = {
  create: true,
  edit: true,
  editHindi: true,
  delete: true,
  approve: true,
  approveHindi: true,
  publishDirectly: true,
}

/** The edit screen of a page. */
export const editorUrl = (item: Item) => `/content/${item.contentType.key}/${item.id}`

export async function editorBackend(
  page: Page,
  options: { item?: Item; me?: typeof SUPER_ADMIN } = {},
) {
  const media = await mediaBackend(page, options.me ?? SUPER_ADMIN)
  const { api } = media
  let item = options.item ?? ITEM
  const type = item.contentType
  const path = `/api/backend/cms/content-items/${item.id}`
  const saves: SaveBody[] = []
  api.on('GET', '/api/backend/cms/content-types', () => ({
    status: 200,
    body: [
      { key: 'programme', displayName: 'Programme', itemCount: 3, can: CAN },
      { key: 'static', displayName: 'Static Page', itemCount: 90, can: CAN },
      { key: 'news', displayName: 'News', itemCount: 6, can: CAN },
    ],
  }))
  api.on('GET', path, () => ({ status: 200, body: item }))
  api.on('GET', `/api/backend/cms/content-types/${type.key}/form`, () => ({
    status: 200,
    body: fixture<Form>(`form-${type.key}.json`),
  }))
  api.on('GET', '/api/backend/cms/tags', () => ({ status: 200, body: TAGS }))
  api.on('GET', '/api/backend/cms/departments', () => ({
    status: 200,
    body: [{ id: 1, key: 'web', name: 'Web', isActive: true, orderIndex: 1, itemCount: 600 }],
  }))
  return {
    ...media,
    saves,
    /** What the next GET of the page returns (someone else saved it). */
    setItem(next: Item) {
      item = next
    },
    onSave(reply: (body: SaveBody) => { status: number; body?: unknown }) {
      api.on('PUT', path, ({ body }) => {
        saves.push(body as SaveBody)
        return reply(body as SaveBody)
      })
    },
  }
}
