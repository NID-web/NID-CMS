import type { Page } from '@playwright/test'
import type { components } from '../src/lib/api/schema'
import { mockApi, startSession, SUPER_ADMIN } from './mock-api'
import { figure } from './png'

// A scripted media library (media-storage-implementation.md §2 and §7), for
// the library's specs and the picker's in the item editor.

type Media = components['schemas']['MediaDto']
type MediaDetail = components['schemas']['MediaDetailDto']

const ONE_PIXEL_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
)

export function media(id: string, mediaType: Media['mediaType'], name: string): Media {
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

export const LIBRARY: Media[] = [
  media('img-1', 'IMAGE', 'kiln.jpg'),
  media('img-2', 'IMAGE', 'campus.jpg'),
  media('vid-1', 'VIDEO', 'convocation.mp4'),
  { ...media('doc-1', 'DOCUMENT', 'tender.pdf'), title: 'Tender notice' },
]

/** A scripted /cms/media that filters like the real one. */
export async function mediaBackend(page: Page, me = SUPER_ADMIN) {
  await startSession(page.context())
  const api = await mockApi(page, { me })
  const library = [...LIBRARY]
  const listQueries: URLSearchParams[] = []
  const uploads: string[] = []
  const uploadBuffers: Buffer[] = []
  const patches: { id: string; body: Record<string, unknown> }[] = []
  const usages = new Map<string, MediaDetail['usages']>()

  // The files themselves, so previews and the position popup draw real
  // pixels: a small picture with the file's own shape.
  const pictures = new Map<string, Buffer>()
  await page.route('http://media.invalid/**', (route) => {
    const item = library.find((m) => m.url === route.request().url())
    if (!item?.width || !item.height) return route.fulfill({ status: 404 })
    const scale = Math.min(1, 480 / item.width)
    const key = `${item.width}x${item.height}`
    if (!pictures.has(key)) {
      pictures.set(key, figure(Math.round(item.width * scale), Math.round(item.height * scale)))
    }
    return route.fulfill({ status: 200, contentType: 'image/png', body: pictures.get(key) })
  })

  // A photo's bytes from this app's origin, for cropping one in the library.
  const pictureOf = (item: Media) => figure(item.width ?? 600, item.height ?? 400)
  await page.route('**/api/media-file/*', (route) => {
    const id = new URL(route.request().url()).pathname.split('/').pop()
    const item = library.find((m) => m.id === id)
    if (!item) {
      return route.fulfill({
        status: 404,
        contentType: 'application/json',
        body: JSON.stringify({ message: 'Media file not found.' }),
      })
    }
    return route.fulfill({ status: 200, contentType: 'image/png', body: pictureOf(item) })
  })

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
  function serve(item: Media) {
    api.on('GET', `/api/backend/cms/media/${item.id}`, () => {
      const current = library.find((m) => m.id === item.id)
      return current
        ? { status: 200, body: { ...current, usages: usages.get(item.id) ?? [], themes: [] } }
        : { status: 404, body: { message: 'Media file not found.' } }
    })
    // §7 PATCH: fields left out stay; the focal point comes back as `focal`.
    api.on('PATCH', `/api/backend/cms/media/${item.id}`, ({ body }) => {
      const changes = body as Record<string, unknown>
      patches.push({ id: item.id, body: changes })
      const at = library.findIndex((m) => m.id === item.id)
      const { focalX, focalY, ...fields } = changes
      const next: Media = { ...library[at], ...fields }
      if (typeof focalX === 'number' && typeof focalY === 'number') {
        next.focal = { x: focalX, y: focalY }
      }
      library[at] = next
      return { status: 200, body: next }
    })
  }
  LIBRARY.forEach(serve)
  api.on('POST', '/api/backend/cms/media', ({ raw, buffer }) => {
    uploads.push(raw ?? '')
    uploadBuffers.push(buffer ?? Buffer.alloc(0))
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
    uploadBuffers,
    patches,
    usages,
    /** Another file in the library, e.g. a portrait. */
    addMedia(item: Media) {
      library.push(item)
      serve(item)
    },
    lastListQuery: () => listQueries[listQueries.length - 1],
  }
}

export const chooseFile = (page: Page, name = 'upload.png', mimeType = 'image/png') =>
  page
    .getByRole('dialog')
    .locator('input[type="file"]')
    .first()
    .setInputFiles({ name, mimeType, buffer: ONE_PIXEL_PNG })
