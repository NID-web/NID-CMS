import { NextResponse, type NextRequest } from 'next/server'

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS'])

/**
 * Refuses a mutating request whose Origin isn't this app. The session lives in
 * cookies the browser attaches on its own, so without this a page on another
 * site could post to /api/* as the logged-in editor. Browsers send Origin on
 * every non-GET fetch, same-origin included, so a missing one is refused too.
 *
 * Returns the 403 to send, or null when the request may go ahead.
 */
export function rejectCrossOrigin(request: NextRequest): NextResponse | null {
  if (SAFE_METHODS.has(request.method.toUpperCase())) return null
  const origin = request.headers.get('origin')
  if (origin && origin === request.nextUrl.origin) return null
  return NextResponse.json({ message: 'Cross-origin request refused.' }, { status: 403 })
}
