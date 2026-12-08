import { NextRequest } from 'next/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// The backend's POST /auth/refresh, as the route reaches it.
const backendRefresh = vi.hoisted(() => vi.fn())
vi.mock('@/server/backend', () => ({
  publicBackend: () => ({ POST: backendRefresh }),
  BackendUnreachableError: class extends Error {},
}))

const { POST } = await import('./route')

const NOW = 1_800_000_000_000
const jwt = (payload: object) =>
  ['e30', Buffer.from(JSON.stringify(payload)).toString('base64url'), 'sig'].join('.')

/** A refresh from the browser, carrying `refreshToken` in nid_rt. */
const refreshRequest = (refreshToken: string) =>
  new NextRequest('http://localhost:3001/api/auth/refresh', {
    method: 'POST',
    headers: {
      host: 'localhost:3001',
      origin: 'http://localhost:3001',
      cookie: `nid_rt=${refreshToken}`,
    },
  })

const cookiesOf = (res: Response) => res.headers.getSetCookie().sort()
/** Name and value only: Max-Age shrinks as the tokens' expiry gets closer. */
const cookieValues = (res: Response) => cookiesOf(res).map((cookie) => cookie.split(';')[0])

let issued = 0
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
  backendRefresh.mockReset()
  backendRefresh.mockImplementation(async () => {
    issued++
    return {
      data: {
        accessToken: jwt({ exp: Date.now() / 1000 + 900, n: issued }),
        refreshToken: jwt({ exp: Date.now() / 1000 + 7 * 86_400, n: issued }),
        accessTokenExpiresIn: '15m',
        mustChangePassword: false,
      },
      response: new Response(null, { status: 200 }),
    }
  })
})
afterEach(() => {
  vi.useRealTimers()
})

describe('POST /api/auth/refresh', () => {
  it('passes the new pair on as cookies', async () => {
    const res = await POST(refreshRequest('old-token'), undefined)

    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ mustChangePassword: false })
    expect(backendRefresh).toHaveBeenCalledWith('/auth/refresh', {
      body: { refreshToken: 'old-token' },
    })
    expect(cookieValues(res).some((c) => /^nid_rt=.+/.test(c))).toBe(true)
    expect(cookieValues(res).some((c) => /^nid_at=.+/.test(c))).toBe(true)
  })

  it('sends a repeated token to the backend, which owns the grace (§3)', async () => {
    await POST(refreshRequest('old-token'), undefined)
    await POST(refreshRequest('old-token'), undefined)

    expect(backendRefresh).toHaveBeenCalledTimes(2)
  })

  it('ends the session on a 401', async () => {
    backendRefresh.mockResolvedValue({
      error: { message: 'Refresh token already used', statusCode: 401 },
      response: new Response(null, { status: 401 }),
    })
    const res = await POST(refreshRequest('old-token'), undefined)

    expect(res.status).toBe(401)
    expect(await res.json()).toMatchObject({ message: 'Refresh token already used' })
    expect(cookiesOf(res).some((c) => c.startsWith('nid_rt=;'))).toBe(true)
  })

  it('leaves the session alone on a 5xx', async () => {
    backendRefresh.mockResolvedValue({
      error: undefined,
      response: new Response(null, { status: 503, statusText: 'Service Unavailable' }),
    })
    const res = await POST(refreshRequest('old-token'), undefined)

    expect(res.status).toBe(503)
    expect(await res.json()).toEqual({ message: 'Service Unavailable' })
    expect(cookiesOf(res)).toEqual([])
  })
})
