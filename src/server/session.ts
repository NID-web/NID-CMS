import 'server-only'

import type { NextResponse } from 'next/server'
import type { components } from '@/lib/api/schema'
import {
  ACCESS_COOKIE,
  ACCESS_EXPIRY_COOKIE,
  REFRESH_COOKIE,
  REFRESH_COOKIE_PATH,
  REFRESH_LIFETIME_SECONDS,
} from '@/lib/session-cookies'
import { accessTokenExpiry } from './tokens'

type TokenResponse = components['schemas']['TokenResponseDto']

// Plain HTTP on localhost in development; Secure everywhere else.
const secure = process.env.NODE_ENV === 'production'

/**
 * Stores a token pair from login, refresh or change-password. The tokens go
 * only into httpOnly cookies: the browser never sees them (CLAUDE.md).
 */
export function setSessionCookies(res: NextResponse, tokens: TokenResponse, now = Date.now()) {
  const expiresAt = accessTokenExpiry(tokens.accessToken, tokens.accessTokenExpiresIn, now)
  const accessMaxAge = Math.max(1, Math.floor((expiresAt - now) / 1000))

  res.cookies.set(ACCESS_COOKIE, tokens.accessToken, {
    httpOnly: true,
    secure,
    sameSite: 'lax',
    path: '/',
    maxAge: accessMaxAge,
  })
  // Strict and scoped to /api/auth: only the refresh and logout handlers need
  // it, so it never rides along on page loads or /cms calls.
  res.cookies.set(REFRESH_COOKIE, tokens.refreshToken, {
    httpOnly: true,
    secure,
    sameSite: 'strict',
    path: REFRESH_COOKIE_PATH,
    maxAge: REFRESH_LIFETIME_SECONDS,
  })
  // Lives as long as the refresh token, not the access token: after the access
  // token lapses, the browser and proxy.ts still need to know a session may
  // exist (nid_rt is invisible to both), and a past value tells the browser to
  // refresh before its next request.
  res.cookies.set(ACCESS_EXPIRY_COOKIE, String(expiresAt), {
    httpOnly: false,
    secure,
    sameSite: 'lax',
    path: '/',
    maxAge: REFRESH_LIFETIME_SECONDS,
  })
}

export function clearSessionCookies(res: NextResponse) {
  const gone = { secure, maxAge: 0 }
  res.cookies.set(ACCESS_COOKIE, '', { ...gone, httpOnly: true, sameSite: 'lax', path: '/' })
  res.cookies.set(REFRESH_COOKIE, '', {
    ...gone,
    httpOnly: true,
    sameSite: 'strict',
    path: REFRESH_COOKIE_PATH,
  })
  res.cookies.set(ACCESS_EXPIRY_COOKIE, '', { ...gone, sameSite: 'lax', path: '/' })
}
