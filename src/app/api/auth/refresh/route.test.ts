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
  it('answers a repeated old token within 30 s from memory, with the same cookies', async () => {
    // A unique token per test: the route's memory is shared across the file.
    const first = await POST(refreshRequest('old-token-a'), undefined)
    vi.setSystemTime(NOW + 29_000)
    const second = await POST(refreshRequest('old-token-a'), undefined)

    expect(backendRefresh).toHaveBeenCalledTimes(1)
    expect([first.status, second.status]).toEqual([200, 200])
    expect(cookieValues(second)).toEqual(cookieValues(first))
    expect(cookieValues(first).some((c) => /^nid_rt=.+/.test(c))).toBe(true)
  })

  it('calls the backend again after 30 s', async () => {
    await POST(refreshRequest('old-token-b'), undefined)
    vi.setSystemTime(NOW + 30_001)
    await POST(refreshRequest('old-token-b'), undefined)

    expect(backendRefresh).toHaveBeenCalledTimes(2)
  })

  it('still ends the session on a 401, and remembers nothing', async () => {
    backendRefresh.mockResolvedValue({
      error: { message: 'Refresh token already used', statusCode: 401 },
      response: new Response(null, { status: 401 }),
    })
    const res = await POST(refreshRequest('old-token-c'), undefined)
    await POST(refreshRequest('old-token-c'), undefined)

    expect(res.status).toBe(401)
    expect(await res.json()).toMatchObject({ message: 'Refresh token already used' })
    expect(cookiesOf(res).some((c) => c.startsWith('nid_rt=;'))).toBe(true)
    expect(backendRefresh).toHaveBeenCalledTimes(2)
  })
})
