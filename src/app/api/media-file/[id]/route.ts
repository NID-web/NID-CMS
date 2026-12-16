import { NextResponse, type NextRequest } from 'next/server'
import type { Media } from '@/lib/media'
import { ACCESS_COOKIE } from '@/lib/session-cookies'
import { backendBaseUrl, backendFetch } from '@/server/backend'
import { apiHandler } from '@/server/respond'

// GET /api/media-file/:id: a library image's own bytes, from this app's origin,
// so the browser can crop it (CropPhotoButton). The media host sends no CORS
// header: a page can show the image, but a canvas can't read it.

type Context = { params: Promise<{ id: string }> }

async function mediaFile(request: NextRequest, { params }: Context): Promise<Response> {
  const token = request.cookies.get(ACCESS_COOKIE)?.value
  if (!token) return NextResponse.json({ message: 'Not logged in.' }, { status: 401 })

  // The backend says whether this user may see the file, and where it is. The
  // address is never taken from the browser.
  const { id } = await params
  const base = backendBaseUrl()
  const found = await backendFetch(`${base}/cms/media/${encodeURIComponent(id)}`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  if (!found.ok) {
    return new NextResponse(await found.text(), {
      status: found.status,
      headers: { 'content-type': found.headers.get('content-type') ?? 'application/json' },
    })
  }
  const media = (await found.json()) as Media
  if (media.mediaType !== 'IMAGE') {
    return NextResponse.json({ message: 'Only photos can be cropped.' }, { status: 400 })
  }
  // Files are served by the backend's own host (media-storage-implementation.md
  // §7). Anything else is not fetched from this server.
  if (new URL(media.url).hostname !== new URL(base).hostname) {
    return NextResponse.json({ message: 'This photo can’t be opened.' }, { status: 400 })
  }
  // No token: the file is public, and a redirect must not lead elsewhere.
  const file = await backendFetch(media.url, { redirect: 'error' })
  if (!file.ok) {
    // Not a 502: that reads as "the backend could not be reached" (lib/errors.ts).
    return NextResponse.json({ message: 'This photo’s file is missing.' }, { status: 404 })
  }
  // Streamed, not buffered: Vercel refuses a buffered body over 4.5 MB, and
  // photos go up to 5 MB.
  return new NextResponse(file.body, {
    headers: {
      'content-type': media.mimeType,
      'cache-control': 'private, no-store',
      'x-content-type-options': 'nosniff',
    },
  })
}

export const GET = apiHandler<Context>(mediaFile)
