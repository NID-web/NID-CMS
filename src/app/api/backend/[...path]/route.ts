import { NextResponse, type NextRequest } from 'next/server'
import { ACCESS_COOKIE } from '@/lib/session-cookies'
import { backendBaseUrl, backendFetch } from '@/server/backend'
import { backendPath } from '@/server/backend-path'
import { apiHandler } from '@/server/respond'

// The browser's only way to the /cms admin APIs (CLAUDE.md: it never talks to
// the backend directly). The proxy adds the bearer token and passes everything
// else through unchanged; the backend decides what the user may do.

type Context = { params: Promise<{ path: string[] }> }

// Only what the backend needs to read the request; cookies and the rest of the
// browser's headers stay here.
const FORWARDED_REQUEST_HEADERS = ['content-type', 'accept', 'accept-language']
const FORWARDED_RESPONSE_HEADERS = ['content-type', 'content-disposition', 'cache-control', 'etag']

async function proxy(request: NextRequest, { params }: Context): Promise<Response> {
  const path = backendPath((await params).path)
  if (!path) return NextResponse.json({ message: 'Not found.' }, { status: 404 })

  const token = request.cookies.get(ACCESS_COOKIE)?.value
  // No point asking the backend: the browser's client refreshes on 401.
  if (!token) return NextResponse.json({ message: 'Not logged in.' }, { status: 401 })

  const headers = new Headers({ Authorization: `Bearer ${token}` })
  for (const name of FORWARDED_REQUEST_HEADERS) {
    const value = request.headers.get(name)
    if (value) headers.set(name, value)
  }

  const hasBody = request.method !== 'GET' && request.method !== 'HEAD'
  const upstream = await backendFetch(`${backendBaseUrl()}${path}${request.nextUrl.search}`, {
    method: request.method,
    headers,
    body: hasBody ? await request.arrayBuffer() : undefined,
    redirect: 'manual',
  })

  const responseHeaders = new Headers()
  for (const name of FORWARDED_RESPONSE_HEADERS) {
    const value = upstream.headers.get(name)
    if (value) responseHeaders.set(name, value)
  }
  const noBody = upstream.status === 204 || upstream.status === 304
  return new NextResponse(noBody ? null : upstream.body, {
    status: upstream.status,
    headers: responseHeaders,
  })
}

const handler = apiHandler<Context>(proxy)

export { handler as GET, handler as POST, handler as PATCH, handler as PUT, handler as DELETE }
