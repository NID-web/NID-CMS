import { NextRequest } from 'next/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GET } from './route'

const PHOTO = {
  id: 'img-1',
  url: 'https://backend.invalid/media/photo.jpg',
  mediaType: 'IMAGE',
  mimeType: 'image/jpeg',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

const get = (cookie = 'nid_at=token') =>
  GET(
    new NextRequest('http://localhost:3001/api/media-file/img-1', {
      headers: { host: 'localhost:3001', ...(cookie && { cookie }) },
    }),
    { params: Promise.resolve({ id: 'img-1' }) },
  )

const fetchMock = vi.fn<typeof fetch>()
beforeEach(() => {
  vi.stubEnv('NID_API_URL', 'https://backend.invalid')
  vi.stubGlobal('fetch', fetchMock)
  fetchMock.mockReset()
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe('GET /api/media-file/:id', () => {
  it('sends the image’s bytes, with its type, and no token to the file', async () => {
    fetchMock.mockResolvedValueOnce(json(PHOTO)).mockResolvedValueOnce(new Response('bytes'))
    const res = await get()
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toBe('image/jpeg')
    expect(await res.text()).toBe('bytes')
    expect(fetchMock.mock.calls[0][0]).toBe('https://backend.invalid/cms/media/img-1')
    expect(fetchMock.mock.calls[1][0]).toBe(PHOTO.url)
    expect(fetchMock.mock.calls[1][1]?.headers).toBeUndefined()
  })

  it('asks nothing of the backend without a login', async () => {
    expect((await get('')).status).toBe(401)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('passes on the backend’s refusal', async () => {
    fetchMock.mockResolvedValueOnce(json({ message: 'Media file not found.' }, 404))
    const res = await get()
    expect(res.status).toBe(404)
    expect(await res.json()).toEqual({ message: 'Media file not found.' })
  })

  it('says when the file itself is missing', async () => {
    fetchMock
      .mockResolvedValueOnce(json(PHOTO))
      .mockResolvedValueOnce(new Response('', { status: 404 }))
    const res = await get()
    expect(res.status).toBe(404)
    expect(await res.json()).toEqual({ message: 'This photo’s file is missing.' })
  })

  it('never fetches a file from another host, or one that isn’t an image', async () => {
    fetchMock.mockResolvedValueOnce(json({ ...PHOTO, url: 'http://169.254.169.254/x' }))
    expect((await get()).status).toBe(400)
    fetchMock.mockResolvedValueOnce(json({ ...PHOTO, mediaType: 'DOCUMENT' }))
    expect((await get()).status).toBe(400)
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })
})
