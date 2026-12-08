import { NextResponse } from 'next/server'
import { describe, expect, it } from 'vitest'
import { setSessionCookies } from './session'

const NOW = 1_800_000_000_000
const jwt = (payload: object) =>
  ['e30', Buffer.from(JSON.stringify(payload)).toString('base64url'), 'sig'].join('.')

describe('setSessionCookies', () => {
  it('expires each cookie with its own token', () => {
    const res = NextResponse.json({})
    setSessionCookies(
      res,
      {
        accessToken: jwt({ exp: NOW / 1000 + 900 }),
        // A rotated refresh token that keeps its family's original expiry.
        refreshToken: jwt({ exp: NOW / 1000 + 2 * 86_400 }),
        accessTokenExpiresIn: '15m',
        mustChangePassword: false,
      },
      NOW,
    )

    expect(res.cookies.get('nid_at')).toMatchObject({ maxAge: 900, httpOnly: true, path: '/' })
    expect(res.cookies.get('nid_rt')).toMatchObject({
      maxAge: 2 * 86_400,
      httpOnly: true,
      sameSite: 'strict',
      path: '/api/auth',
    })
    // Outlives nid_at so the browser and proxy.ts can tell a session may exist.
    expect(res.cookies.get('nid_at_exp')).toMatchObject({
      value: String(NOW + 900_000),
      maxAge: 2 * 86_400,
      httpOnly: false,
    })
  })
})
