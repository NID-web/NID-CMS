import { NextResponse, type NextRequest } from 'next/server'

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS'])

/**
 * Refuses a mutating request whose Origin isn't this app. The session lives in
 * cookies the browser attaches on its own, so without this a page on another
 * site could post to /api/* as the logged-in editor. Browsers send Origin on
 * every non-GET fetch, same-origin included, so a missing one is refused too.
 *
 * In production "this app" is APP_URL (e.g. https://admin.nid.edu) and
 * nothing else, so the check never rests on Host or X-Forwarded-Host, which a
 * misconfigured proxy could pass through from the client. Without APP_URL a
 * production server refuses every mutation rather than guess.
 *
 * In development it is the host the browser addressed (Host, or
 * X-Forwarded-Host behind a proxy), not request.nextUrl: that is always the
 * host the server was started with (localhost), whichever host was used, and
 * testing uses both localhost and 127.0.0.1. A page on another site can't set
 * either header on a request it sends.
 *
 * Returns the response to send, or null when the request may go ahead.
 */
export function rejectCrossOrigin(
  request: NextRequest,
  config: OriginConfig = originConfig(),
): NextResponse | null {
  if (SAFE_METHODS.has(request.method.toUpperCase())) return null
  if (config.production) {
    if (!config.appOrigin) {
      return NextResponse.json(
        { message: 'The CMS is misconfigured: APP_URL is not set.' },
        { status: 500 },
      )
    }
    if (request.headers.get('origin') === config.appOrigin) return null
  } else if (isSameHost(request)) {
    return null
  }
  return NextResponse.json({ message: 'Cross-origin request refused.' }, { status: 403 })
}

export interface OriginConfig {
  production: boolean
  /** APP_URL's origin ("https://admin.nid.edu"), or null if unset or unreadable. */
  appOrigin: string | null
}

export function originConfig(env: Record<string, string | undefined> = process.env): OriginConfig {
  return { production: env.NODE_ENV === 'production', appOrigin: originOf(env.APP_URL) }
}

function originOf(value: string | undefined): string | null {
  if (!value) return null
  try {
    const { origin } = new URL(value)
    return origin === 'null' ? null : origin
  } catch {
    return null
  }
}

function isSameHost(request: NextRequest): boolean {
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
