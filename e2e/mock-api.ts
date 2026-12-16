import type { BrowserContext, Page, Route } from '@playwright/test'
import type { components } from '../src/lib/api/schema'

type Me = components['schemas']['MeDto']

export const SUPER_ADMIN: Me = {
  id: 1,
  name: 'Asha Rao',
  email: 'asha@example.invalid',
  mustChangePassword: false,
  isSuperAdmin: true,
  roles: [{ id: 1, name: 'Super Admin' }],
  permissions: [],
  allDepartments: true,
  departments: [{ id: 1, key: 'web', name: 'Web' }],
  allLanguages: true,
  languages: ['en'],
}

export const NEWS_EDITOR: Me = {
  ...SUPER_ADMIN,
  id: 2,
  name: 'Ravi Kumar',
  email: 'ravi@example.invalid',
  isSuperAdmin: false,
  roles: [{ id: 7, name: 'News Editor' }],
  permissions: [
    'content.news.view',
    'content.news.create',
    'content.news.edit',
    'content.news.submit',
  ],
  allDepartments: false,
  allLanguages: false,
}

const ORIGIN = 'http://localhost:3001'

/**
 * For a client-side navigation into the content editor. The App Router changes
 * the URL only once the route's payload and chunks have loaded, and the editor's
 * (Tiptap, ProseMirror) are the heaviest the dev server sends to a fresh
 * context: with every worker busy that took over 5 s, past expect's default.
 */
export const EDITOR_NAVIGATION = { timeout: 15_000 }
const MINUTE = 60_000

type Reply = { status: number; body?: unknown }
type Handler = (request: {
  body: unknown
  /** The raw body, e.g. a multipart upload's. */
  raw: string | null
  /** The same as bytes, for a file's exact contents. */
  buffer: Buffer | null
  query: URLSearchParams
}) => Reply | Promise<Reply>

/**
 * Stands in for this app's /api routes at the network level, so the screens
 * and the browser client run for real against a scripted backend. Like the
 * real handlers, login and refresh set nid_at_exp (the only session cookie the
 * browser can see) and a refresh that fails clears it.
 */
export async function mockApi(page: Page, options: { me?: Me } = {}) {
  const context = page.context()
  const state = {
    me: options.me ?? SUPER_ADMIN,
    /** The access token has expired: session calls answer 401 until a refresh. */
    accessExpired: false,
    refreshStatus: 200,
    calls: [] as { method: string; path: string; status: number }[],
    handlers: new Map<string, Handler>(),
  }

  const count = (path: string, status?: number) =>
    state.calls.filter((c) => c.path === path && (status === undefined || c.status === status))
      .length

  function defaultReply(method: string, path: string): Reply | Promise<Reply> {
    if (path === '/api/auth/refresh') {
      if (state.refreshStatus !== 200) {
        return context
          .clearCookies()
          .then(() => ({ status: 401, body: { message: 'Invalid or expired refresh token' } }))
      }
      state.accessExpired = false
      return startSession(context).then(() => ({
        status: 200,
        body: { mustChangePassword: state.me.mustChangePassword },
      }))
    }
    if (path === '/api/auth/logout') {
      return context.clearCookies().then(() => ({ status: 204 }))
    }
    if (state.accessExpired) return { status: 401, body: { message: 'Unauthorized' } }
    if (method === 'GET' && path === '/api/auth/me') return { status: 200, body: state.me }
    // Every screen's menu asks for these; specs about content mock them.
    if (method === 'GET' && path === '/api/backend/cms/content-types') {
      return { status: 200, body: [] }
    }
    return { status: 404, body: { message: `No mock for ${method} ${path}` } }
  }

  await page.route('**/api/**', async (route: Route) => {
    const request = route.request()
    const method = request.method()
    const url = new URL(request.url())
    const path = url.pathname
    const handler = state.handlers.get(`${method} ${path}`)
    const reply = handler
      ? await handler({
          body: jsonBody(request),
          raw: request.postData(),
          buffer: request.postDataBuffer(),
          query: url.searchParams,
        })
      : await defaultReply(method, path)
    state.calls.push({ method, path, status: reply.status })
    await route.fulfill({
      status: reply.status,
      contentType: 'application/json',
      body: reply.body === undefined ? '' : JSON.stringify(reply.body),
    })
  })

  return {
    state,
    count,
    on(method: string, path: string, handler: Handler) {
      state.handlers.set(`${method} ${path}`, handler)
    },
  }
}

/** What the real handlers leave behind after a login or refresh. */
export function startSession(context: BrowserContext, expiresAt = Date.now() + 15 * MINUTE) {
  return context.addCookies([{ name: 'nid_at_exp', value: String(expiresAt), url: ORIGIN }])
}

/** The JSON body, or null for anything else (a multipart upload). */
function jsonBody(request: { postDataJSON(): unknown }): unknown {
  try {
    return request.postDataJSON()
  } catch {
    return null
  }
}
