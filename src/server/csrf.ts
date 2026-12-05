import { NextResponse, type NextRequest } from 'next/server'

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS'])

/**
 * Refuses a mutating request whose Origin isn't this app. The session lives in
 * cookies the browser attaches on its own, so without this a page on another
 * site could post to /api/* as the logged-in editor. Browsers send Origin on
 * every non-GET fetch, same-origin included, so a missing one is refused too.
 *
 * "This app" is the host the browser addressed (Host, or X-Forwarded-Host
 * behind a proxy), not request.nextUrl: in development that is always the
 * host the server was started with (localhost), whichever host was used.
 * A page on another site can't set either header on a request it sends.
 *
 * Returns the 403 to send, or null when the request may go ahead.
 */
export function rejectCrossOrigin(request: NextRequest): NextResponse | null {
  if (SAFE_METHODS.has(request.method.toUpperCase())) return null
  if (isSameOrigin(request)) return null
  return NextResponse.json({ message: 'Cross-origin request refused.' }, { status: 403 })
}

function isSameOrigin(request: NextRequest): boolean {
  const origin = request.headers.get('origin')
  const host = firstValue(request.headers.get('x-forwarded-host') ?? request.headers.get('host'))
  if (!origin || !host) return false
  let url: URL
  try {
    url = new URL(origin)
  } catch {
    return false // "null", from a sandboxed frame or a privacy redirect
  }
  const proto = firstValue(request.headers.get('x-forwarded-proto'))
  const protocol = proto ? `${proto}:` : request.nextUrl.protocol
  return url.host === host.toLowerCase() && url.protocol === protocol
}

// A chain of proxies may list several values; the first is the client's.
function firstValue(header: string | null): string | undefined {
  return header?.split(',')[0]?.trim() || undefined
}
