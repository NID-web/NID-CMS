import { describe, expect, it, vi } from 'vitest'
import {
  ApiError,
  createApiClient,
  ForbiddenError,
  PasswordChangeRequiredError,
  SessionExpiredError,
  type ApiClient,
  type ApiClientDeps,
  type Me,
} from './client'

const NOW = 1_800_000_000_000
const MINUTE = 60_000

const json = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })

/**
 * A fake of this app's /api routes and the browser around them. One "browser"
 * (cookie jar, Web Lock, server) can host several tabs, each its own client
 * with its own in-memory state, as real tabs are.
 */
function fakeBrowser(options: { expiry?: number | null; accessValid?: boolean } = {}) {
  const state = {
    expiry: options.expiry === undefined ? NOW + 10 * MINUTE : options.expiry,
    accessValid: options.accessValid ?? false,
    refreshStatus: 200,
    refreshCalls: 0,
    /** Extra time the refresh takes, to hold it in flight. */
    refreshDelay: 0,
    /** Responses for specific paths, overriding the default 200. */
    routes: new Map<string, () => Response | Promise<Response>>(),
    calls: [] as { path: string; body?: BodyInit | null }[],
  }

  let lockTail: Promise<unknown> = Promise.resolve()
  const withRefreshLock: ApiClientDeps['withRefreshLock'] = (task) => {
    const run = lockTail.then(task)
    lockTail = run.catch(() => undefined)
    return run
  }

  const fetch = vi.fn(async (input: string | Request, init?: RequestInit) => {
    const path = typeof input === 'string' ? input : new URL(input.url).pathname
    state.calls.push({ path, body: init?.body })
    // Let other requests interleave, as real network calls do.
    await new Promise((resolve) => setTimeout(resolve, 1))

    if (path === '/api/auth/refresh') {
      state.refreshCalls++
      if (state.refreshDelay)
        await new Promise((resolve) => setTimeout(resolve, state.refreshDelay))
      if (state.refreshStatus !== 200)
        return json(state.refreshStatus, { message: 'Invalid or expired refresh token' })
      state.accessValid = true
      state.expiry = NOW + 15 * MINUTE
      return json(200, { mustChangePassword: false })
    }
    const route = state.routes.get(path)
    if (route) return route()
    if (path === '/api/auth/login') return json(401, { message: 'Invalid email or password' })
    if (!state.accessValid) return json(401, { message: 'Unauthorized' })
    return json(200, { ok: true, path })
  })

  function tab(path = '/users?page=2', hooks: Parameters<ApiClient['setSessionHooks']>[0] = {}) {
    const navigate = vi.fn()
    const onSessionEnded = vi.fn()
    const client = createApiClient({
      fetch,
      withRefreshLock,
      readAccessExpiry: () => state.expiry,
      navigate,
      currentPath: () => path,
      now: () => NOW,
    })
    client.setSessionHooks({ onSessionEnded, ...hooks })
    return { client, navigate, onSessionEnded }
  }

  const callsTo = (path: string) => state.calls.filter((c) => c.path === path).length

  return { state, fetch, tab, callsTo }
}

describe('api client: single refresh', () => {
  it('refreshes once for five concurrent 401s and retries every request', async () => {
    const browser = fakeBrowser()
    const { client } = browser.tab()

    const paths = [1, 2, 3, 4, 5].map((n) => `/api/backend/cms/users/${n}`)
    const responses = await Promise.all(paths.map((p) => client.fetch(p)))

    expect(responses.map((r) => r.status)).toEqual([200, 200, 200, 200, 200])
    expect(browser.state.refreshCalls).toBe(1)
    for (const p of paths) expect(browser.callsTo(p)).toBe(2)
  })

  it('refreshes once across two tabs: the second sees nid_at_exp moved and only retries', async () => {
    const browser = fakeBrowser()
    const a = browser.tab()
    const b = browser.tab()

    const [ra, rb] = await Promise.all([
      a.client.fetch('/api/backend/cms/roles'),
      b.client.fetch('/api/backend/cms/departments'),
    ])

    expect([ra.status, rb.status]).toEqual([200, 200])
    expect(browser.state.refreshCalls).toBe(1)
    expect(browser.callsTo('/api/backend/cms/departments')).toBe(2)
  })

  it('does not refresh again for a 401 that lands after another refresh finished', async () => {
    const browser = fakeBrowser()
    let slowCalls = 0
    // Sent with the old token alongside a fast request, but answered only
    // after the fast one's refresh has finished and released the lock.
    browser.state.routes.set('/api/backend/cms/slow', async () => {
      slowCalls++
      if (slowCalls > 1) return json(200, { ok: true })
      await new Promise((resolve) => setTimeout(resolve, 30))
      return json(401)
    })
    const { client } = browser.tab()

    const [fast, slow] = await Promise.all([
      client.fetch('/api/backend/cms/roles'),
      client.fetch('/api/backend/cms/slow'),
    ])

    expect([fast.status, slow.status]).toEqual([200, 200])
    expect(browser.state.refreshCalls).toBe(1)
    expect(slowCalls).toBe(2)
  })

  it('retries a POST with the same body', async () => {
    const browser = fakeBrowser()
    const { client } = browser.tab()
    const body = JSON.stringify({ name: 'Web Editor' })

    await client.fetch('/api/backend/cms/roles', { method: 'POST', body })

    const posts = browser.state.calls.filter((c) => c.path === '/api/backend/cms/roles')
    expect(posts.map((c) => c.body)).toEqual([body, body])
  })

  it('returns a second 401 to the caller instead of refreshing again', async () => {
    const browser = fakeBrowser()
    browser.state.routes.set('/api/auth/change-password', () =>
      json(401, { message: 'Current password is incorrect' }),
    )
    const { client, navigate } = browser.tab()

    const res = await client.fetch('/api/auth/change-password', { method: 'POST' })

    expect(res.status).toBe(401)
    expect(browser.state.refreshCalls).toBe(1)
    expect(navigate).not.toHaveBeenCalled()
  })

  it('never refreshes for a 401 from login', async () => {
    const browser = fakeBrowser()
    const { client } = browser.tab()

    const res = await client.fetch('/api/auth/login', { method: 'POST' })

    expect(res.status).toBe(401)
    expect(browser.state.refreshCalls).toBe(0)
  })
})

describe('api client: proactive refresh', () => {
  it('refreshes before sending when the access token expires within a minute', async () => {
    const browser = fakeBrowser({ expiry: NOW + 30_000, accessValid: false })
    const { client } = browser.tab()

    const res = await client.fetch('/api/backend/cms/roles')

    expect(res.status).toBe(200)
    expect(browser.state.calls.map((c) => c.path)).toEqual([
      '/api/auth/refresh',
      '/api/backend/cms/roles',
    ])
  })

  it('leaves a token with time to spare alone', async () => {
    const browser = fakeBrowser({ accessValid: true })
    const { client } = browser.tab()

    await client.fetch('/api/backend/cms/roles')

    expect(browser.state.refreshCalls).toBe(0)
  })
})

describe('api client: session over', () => {
  it('goes to /login?next= when the refresh is refused, once for all requests', async () => {
    const browser = fakeBrowser()
    browser.state.refreshStatus = 401
    const { client, navigate, onSessionEnded } = browser.tab('/users?page=2')

    const results = await Promise.allSettled([
      client.fetch('/api/backend/cms/users'),
      client.fetch('/api/backend/cms/roles'),
    ])

    for (const result of results) {
      expect(result.status).toBe('rejected')
      expect((result as PromiseRejectedResult).reason).toBeInstanceOf(SessionExpiredError)
    }
    expect(browser.state.refreshCalls).toBe(1)
    expect(onSessionEnded).toHaveBeenCalledTimes(1)
    expect(navigate).toHaveBeenCalledTimes(1)
    expect(navigate).toHaveBeenCalledWith('/login?next=%2Fusers%3Fpage%3D2')
  })

  it('fails the request but keeps the session when the refresh hits a server error', async () => {
    const browser = fakeBrowser()
    browser.state.refreshStatus = 502
    const { client, navigate } = browser.tab()

    await expect(client.fetch('/api/backend/cms/users')).rejects.toBeInstanceOf(ApiError)
    expect(navigate).not.toHaveBeenCalled()
  })
})

describe('api client: 403', () => {
  const me = (mustChangePassword: boolean) => ({ mustChangePassword }) as Me
  const passwordChangeRequired = {
    statusCode: 403,
    message: 'Password change required. Call POST /auth/change-password first.',
    reason: 'PASSWORD_CHANGE_REQUIRED',
  }
  const noMe = vi.fn(async (): Promise<Me> => {
    throw new Error('/auth/me should not be asked')
  })

  it('goes to /change-password on reason PASSWORD_CHANGE_REQUIRED, without asking /auth/me', async () => {
    const browser = fakeBrowser({ accessValid: true })
    browser.state.routes.set('/api/backend/cms/roles', () => json(403, passwordChangeRequired))
    const { client, navigate } = browser.tab('/roles')
    client.setSessionHooks({ loadMe: noMe })

    await expect(client.fetch('/api/backend/cms/roles')).rejects.toBeInstanceOf(
      PasswordChangeRequiredError,
    )
    expect(navigate).toHaveBeenCalledWith('/change-password')
    expect(noMe).not.toHaveBeenCalled()
  })

  it('stays put when already on /change-password', async () => {
    const browser = fakeBrowser({ accessValid: true })
    browser.state.routes.set('/api/backend/cms/roles', () => json(403, passwordChangeRequired))
    const { client, navigate } = browser.tab('/change-password')

    await expect(client.fetch('/api/backend/cms/roles')).rejects.toBeInstanceOf(
      PasswordChangeRequiredError,
    )
    expect(navigate).not.toHaveBeenCalled()
  })

  it('treats any other reason as not allowed, without asking /auth/me', async () => {
    const browser = fakeBrowser({ accessValid: true })
    browser.state.routes.set('/api/backend/cms/roles', () =>
      json(403, { message: 'Not for you', reason: 'SOMETHING_ELSE' }),
    )
    const { client, navigate } = browser.tab('/roles')
    client.setSessionHooks({ loadMe: noMe })

    const error = await client.fetch('/api/backend/cms/roles').catch((e: unknown) => e)

    expect(error).toBeInstanceOf(ForbiddenError)
    expect(error).not.toBeInstanceOf(PasswordChangeRequiredError)
    expect(navigate).not.toHaveBeenCalled()
    expect(noMe).not.toHaveBeenCalled()
  })

  it('falls back to the cached /auth/me when the body has no reason', async () => {
    const browser = fakeBrowser({ accessValid: true })
    browser.state.routes.set('/api/backend/cms/roles', () => json(403, { message: 'Forbidden' }))
    const { client, navigate } = browser.tab('/roles')
    client.setSessionHooks({ loadMe: async () => me(true) })

    await expect(client.fetch('/api/backend/cms/roles')).rejects.toBeInstanceOf(
      PasswordChangeRequiredError,
    )
    expect(navigate).toHaveBeenCalledWith('/change-password')
  })

  it('asks /api/auth/me itself when no cached value is wired up', async () => {
    const browser = fakeBrowser({ accessValid: true })
    browser.state.routes.set('/api/backend/cms/roles', () => json(403))
    browser.state.routes.set('/api/auth/me', () => json(200, me(true)))
    const { client, navigate } = browser.tab()
    client.setSessionHooks({})

    await expect(client.fetch('/api/backend/cms/roles')).rejects.toBeInstanceOf(
      PasswordChangeRequiredError,
    )
    expect(navigate).toHaveBeenCalledWith('/change-password')
  })

  it("throws ForbiddenError with the backend's message otherwise", async () => {
    const browser = fakeBrowser({ accessValid: true })
    browser.state.routes.set('/api/backend/cms/users/1', () =>
      json(403, { message: 'Only a Super Admin can manage a Super Admin account' }),
    )
    const { client, navigate } = browser.tab()
    client.setSessionHooks({ loadMe: async () => me(false) })

    const error = await client.fetch('/api/backend/cms/users/1').catch((e: unknown) => e)

    expect(error).toBeInstanceOf(ForbiddenError)
    expect(error).not.toBeInstanceOf(PasswordChangeRequiredError)
    expect((error as ForbiddenError).message).toBe(
      'Only a Super Admin can manage a Super Admin account',
    )
    expect(navigate).not.toHaveBeenCalled()
  })
})

describe('api client: json()', () => {
  it('throws ApiError with the backend message for a non-2xx', async () => {
    const browser = fakeBrowser({ accessValid: true })
    browser.state.routes.set('/api/backend/cms/roles', () =>
      json(400, { message: ['name must be shorter'] }),
    )
    const { client } = browser.tab()

    const error = await client.json('/api/backend/cms/roles').catch((e: unknown) => e)

    expect(error).toBeInstanceOf(ApiError)
    expect((error as ApiError).status).toBe(400)
    expect((error as ApiError).message).toBe('name must be shorter')
  })
})

describe('api client: leaving while a refresh is in flight', () => {
  // A full page load cuts off a refresh; the backend would already have
  // rotated the token, and the next refresh would reuse the old one (§3 E).

  it('a logout waits for a refresh in another tab to finish', async () => {
    const browser = fakeBrowser()
    browser.state.refreshDelay = 20
    const a = browser.tab()
    const b = browser.tab()
    let refreshedWhenLoggingOut: boolean | undefined

    const request = a.client.fetch('/api/backend/cms/roles')
    // Let tab A's request come back 401 and its refresh start.
    await new Promise((resolve) => setTimeout(resolve, 5))
    await b.client.whenNotRefreshing(async () => {
      refreshedWhenLoggingOut = browser.state.accessValid
      return b.client.fetch('/api/auth/logout', { method: 'POST' })
    })
    await request

    expect(browser.state.refreshCalls).toBe(1)
    expect(refreshedWhenLoggingOut).toBe(true)
  })

  it('going to change-password waits for a refresh in the same tab', async () => {
    const browser = fakeBrowser()
    browser.state.refreshDelay = 20
    // Answered after the other request's refresh has started.
    browser.state.routes.set('/api/backend/cms/users', async () => {
      await new Promise((resolve) => setTimeout(resolve, 5))
      return json(403, { message: 'Password change required.', reason: 'PASSWORD_CHANGE_REQUIRED' })
    })
    const { client, navigate } = browser.tab('/roles')
    let refreshedWhenLeaving: boolean | undefined
    navigate.mockImplementation(() => {
      refreshedWhenLeaving = browser.state.accessValid
    })

    const results = await Promise.allSettled([
      client.fetch('/api/backend/cms/roles'),
      client.fetch('/api/backend/cms/users'),
    ])
    await vi.waitFor(() => expect(navigate).toHaveBeenCalledWith('/change-password'))

    expect(results[1]).toMatchObject({ status: 'rejected' })
    expect(refreshedWhenLeaving).toBe(true)
  })
})
