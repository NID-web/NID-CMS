import { NextResponse, type NextRequest } from 'next/server'
import { ACCESS_COOKIE, ACCESS_EXPIRY_COOKIE, REFRESH_COOKIE } from '@/lib/session-cookies'

// Sends visitors without a session to the login page. It only checks that a
// session cookie exists: whether it is valid is the backend's call, and an
// expired access token is the browser client's to refresh.

const PUBLIC_PATHS = ['/login', '/set-password']

// TEMPORARY: the session test page logs in by itself. Removed in prompt 3.
const DEV_PUBLIC_PATHS = process.env.NODE_ENV === 'production' ? [] : ['/dev/session']

function isPublic(pathname: string) {
  return [...PUBLIC_PATHS, ...DEV_PUBLIC_PATHS].some(
    (path) => pathname === path || pathname.startsWith(`${path}/`),
  )
}

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl
  if (isPublic(pathname)) return NextResponse.next()

  // nid_rt is scoped to /api/auth, so page requests never carry it, and nid_at
  // lapses after 15 minutes. nid_at_exp lives as long as the refresh token and
  // is what shows a session may still exist after the access token is gone.
  const { cookies } = request
  if (
    cookies.has(ACCESS_COOKIE) ||
    cookies.has(REFRESH_COOKIE) ||
    cookies.has(ACCESS_EXPIRY_COOKIE)
  ) {
    return NextResponse.next()
  }

  const login = new URL('/login', request.url)
  login.searchParams.set('next', `${pathname}${search}`)
  return NextResponse.redirect(login)
}

export const config = {
  // Pages only: /api answers 401 itself, and assets must load on the login page.
  matcher: [
    '/((?!api/|_next/static|_next/image|favicon.ico|robots.txt|.*\\.(?:png|jpg|jpeg|gif|svg|webp|ico|woff2?)$).*)',
  ],
}
