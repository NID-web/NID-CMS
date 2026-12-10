// The browser's only way to reach data: every component and every TanStack
// Query function goes through here, and it calls only this app's /api routes
// (CLAUDE.md). It owns staying logged in: refresh on 401, refresh shortly
// before expiry, and never two refreshes at once (cms-access-and-workflow.md §3 E).

import createClient from 'openapi-fetch'
import type { components, paths } from '@/lib/api/schema'
import { parseAccessExpiry } from '@/lib/session-cookies'

export type Me = components['schemas']['MeDto']

/** A non-2xx answer, with the backend's message when it gave one. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly body: unknown = undefined,
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

/**
 * 403 without a password change pending: screens show "You don't have
 * permission" (§3 G). `message` keeps the backend's own reason.
 */
export class ForbiddenError extends ApiError {
  constructor(message: string, body?: unknown) {
    super(403, message, body)
    this.name = 'ForbiddenError'
  }
}

/** 403 because the password must be changed first (§3); the client has gone to /change-password. */
export class PasswordChangeRequiredError extends ForbiddenError {
  constructor(message: string, body?: unknown) {
    super(message, body)
    this.name = 'PasswordChangeRequiredError'
  }
}

/** The refresh token was refused (§3 E): the client has gone to /login. */
export class SessionExpiredError extends Error {
  constructor() {
    super('Your session has ended. Please log in again.')
    this.name = 'SessionExpiredError'
  }
}

/** This app's server couldn't be reached. */
export class NetworkError extends Error {
  constructor(cause: unknown) {
    super('Could not reach the CMS server. Check your connection and try again.', { cause })
    this.name = 'NetworkError'
  }
}

export interface ApiClientDeps {
  fetch: (input: string | Request, init?: RequestInit) => Promise<Response>
  /** Runs `task` while holding the cross-tab refresh lock. */
  withRefreshLock: <T>(task: () => Promise<T>) => Promise<T>
  /** nid_at_exp: when the access token expires (epoch ms), or null. */
  readAccessExpiry: () => number | null
  navigate: (url: string) => void
  /** The current path and query, for /login?next=. */
  currentPath: () => string
  now: () => number
}

export interface SessionHooks {
  /** The session is over: drop cached data before leaving for /login. */
  onSessionEnded?: () => void
}

// cms-access-and-workflow.md §3 table, "Temporary password": the 403 `reason`
// while the password must be changed.
const PASSWORD_CHANGE_REQUIRED = 'PASSWORD_CHANGE_REQUIRED'

const REFRESH_PATH = '/api/auth/refresh'
const ME_PATH = '/api/auth/me'

// These never use the access token, so a 401 from them is an answer, not a
// sign the token expired: login's 401 means a wrong password, refresh's means
// the session is over.
const NO_REFRESH_PATHS = new Set([
  REFRESH_PATH,
  '/api/auth/login',
  '/api/auth/logout',
  '/api/auth/link-info',
  '/api/auth/set-password',
])

// Refresh this long before the access token expires, so a request doesn't
// leave with a token that dies on the way.
export const REFRESH_MARGIN_MS = 60_000

type RefreshOutcome = 'refreshed' | 'already-refreshed' | 'ended'

export function createApiClient(deps: ApiClientDeps) {
  let hooks: SessionHooks = {}
  let refreshing: Promise<RefreshOutcome> | null = null
  let leaving = false

  /**
   * One refresh at a time (§3 E): callers in this tab share one promise, and
   * the Web Lock queues other tabs. `seenExpiry` is nid_at_exp as the caller
   * last saw it. If it has moved on by the time we hold the lock, another tab
   * (or an earlier refresh here) already rotated the token: using our old
   * refresh token now would look like theft and end every session.
   */
  function refreshOnce(seenExpiry: number | null): Promise<RefreshOutcome> {
    refreshing ??= deps
      .withRefreshLock(async (): Promise<RefreshOutcome> => {
        const current = deps.readAccessExpiry()
        if (current !== null && (seenExpiry === null || current > seenExpiry)) {
          return 'already-refreshed'
        }
        const res = await send(REFRESH_PATH, { method: 'POST' })
        if (res.ok) return 'refreshed'
        if (res.status === 401) return 'ended'
        // A 5xx or rate limit: the refresh token wasn't used, so the session
        // may still be fine. Fail this request without logging out.
        throw new ApiError(res.status, messageOf(await readBody(res), res.statusText))
      })
      .finally(() => {
        refreshing = null
      })
    return refreshing
  }

  /** Resolves once no refresh is running in this tab, however it ended. */
  function settled(): Promise<void> {
    return refreshing ? refreshing.then(noop, noop) : Promise.resolve()
  }

  function endSession(): never {
    if (!leaving) {
      leaving = true
      hooks.onSessionEnded?.()
      deps.navigate(`/login?next=${encodeURIComponent(deps.currentPath())}`)
    }
    throw new SessionExpiredError()
  }

  async function send(input: string | Request, init?: RequestInit): Promise<Response> {
    // A Request's body can be read once, so each attempt sends a copy.
    return attemptOnce(() =>
      input instanceof Request ? deps.fetch(input.clone()) : deps.fetch(input, init),
    )
  }

  async function attemptOnce(attempt: () => Promise<Response>): Promise<Response> {
    try {
      return await attempt()
    } catch (error) {
      // The caller cancelled (an upload's Cancel button): not a network fault.
      if (isAbort(error)) throw error
      throw new NetworkError(error)
    }
  }

  // §3 G: a 403 means either "not allowed" or "change your password first",
  // and the backend says which: only `"reason": "PASSWORD_CHANGE_REQUIRED"`
  // is the second.
  async function forbidden(res: Response): Promise<never> {
    const body = await readBody(res)
    const message = messageOf(body, "You don't have permission.")
    if (reasonOf(body) === PASSWORD_CHANGE_REQUIRED) {
      if (pathnameOf(deps.currentPath()) !== '/change-password') {
        // A full page load would cut off a refresh another request in this
        // tab may have started; its new cookies would be lost and the next
        // refresh would reuse the old token (§3 E). Let it finish first.
        void settled().then(() => deps.navigate('/change-password'))
      }
      throw new PasswordChangeRequiredError(message, body)
    }
    throw new ForbiddenError(message, body)
  }

  /**
   * fetch for /api paths. Returns the Response for every status except 403
   * (throws ForbiddenError or PasswordChangeRequiredError) and a session that
   * can't be refreshed (throws SessionExpiredError after going to /login).
   */
  async function apiFetch(input: string | Request, init?: RequestInit): Promise<Response> {
    const path = pathnameOf(input instanceof Request ? input.url : input)
    if (NO_REFRESH_PATHS.has(path)) return send(input, init)
    return withSession(() => send(input, init))
  }

  /** The session rules around one request: refresh before or after it, never two at once. */
  async function withSession(sendOnce: () => Promise<Response>): Promise<Response> {
    const expiry = deps.readAccessExpiry()
    if (expiry !== null && expiry - deps.now() < REFRESH_MARGIN_MS) {
      if ((await refreshOnce(expiry)) === 'ended') endSession()
    }

    const seen = deps.readAccessExpiry()
    let res = await sendOnce()
    if (res.status === 401) {
      // §3 E: refresh once, retry once. A second 401 goes back to the caller.
      if ((await refreshOnce(seen)) === 'ended') endSession()
      res = await sendOnce()
    }
    if (res.status === 403) return forbidden(res)
    return res
  }

  /** apiFetch, then the JSON body; throws ApiError for any other non-2xx. */
  async function json<T>(input: string | Request, init?: RequestInit): Promise<T> {
    const res = await apiFetch(input, init)
    const body = await readBody(res)
    if (!res.ok) throw new ApiError(res.status, messageOf(body, res.statusText), body)
    return body as T
  }

  return {
    fetch: apiFetch,
    json,
    /**
     * apiFetch for a request fetch can't make, such as an upload that reports
     * its progress (XMLHttpRequest). `attempt` sends it once and is called
     * again for the retry after a refresh. It may reject with an AbortError
     * when the caller cancels; any other rejection becomes a NetworkError.
     */
    send(attempt: () => Promise<Response>): Promise<Response> {
      return withSession(() => attemptOnce(attempt))
    },
    /**
     * Runs `task` once no refresh is running in any tab, holding the refresh
     * lock meanwhile, so none starts. For a logout: run alongside a refresh,
     * it would revoke the token the refresh just replaced, and the refresh's
     * new cookies could land after the logout cleared them.
     */
    whenNotRefreshing<T>(task: () => Promise<T>): Promise<T> {
      return deps.withRefreshLock(task)
    },
    /** Called once by the app's providers to connect the query cache. */
    setSessionHooks(next: SessionHooks) {
      hooks = next
    },
  }
}

export type ApiClient = ReturnType<typeof createApiClient>

function noop() {}

function isAbort(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError'
}

function pathnameOf(url: string): string {
  return new URL(url, 'http://cms.invalid').pathname
}

async function readBody(res: Response): Promise<unknown> {
  const text = await res.text()
  if (!text) return undefined
  try {
    return JSON.parse(text)
  } catch {
    return text
  }
}

// NestJS gives { message: string } or, for validation, { message: string[] }.
function messageOf(body: unknown, fallback: string): string {
  return bodyMessage(body) ?? fallback
}

/** The 403 body's `reason`, when it has one (§3 G). */
function reasonOf(body: unknown): unknown {
  return body && typeof body === 'object' && 'reason' in body
    ? (body as { reason: unknown }).reason
    : undefined
}

/** The backend's own message in an error body, if it gave one. */
export function bodyMessage(body: unknown): string | undefined {
  const message = body && typeof body === 'object' ? (body as { message?: unknown }).message : body
  if (Array.isArray(message)) return message.join(' ')
  return typeof message === 'string' && message ? message : undefined
}

// Everything browser-only is read at call time: this module is also imported
// while rendering on the server, where none of it exists.
export const api = createApiClient({
  fetch: (input, init) => globalThis.fetch(input, init),
  withRefreshLock: (task) =>
    // Without Web Locks (very old browsers, insecure origins) only the in-tab
    // single-flight protects the refresh token.
    typeof navigator !== 'undefined' && navigator.locks
      ? // The lock waits for the task's promise and resolves with its value;
        // the DOM typings don't model a promise-returning callback.
        (navigator.locks.request('nid-refresh', task) as Promise<never>)
      : task(),
  readAccessExpiry: () => parseAccessExpiry(document.cookie),
  navigate: (url) => window.location.assign(url),
  currentPath: () => `${window.location.pathname}${window.location.search}`,
  now: () => Date.now(),
})

/** /auth/me, for TanStack Query and for the 403 check. */
export const ME_QUERY_KEY = ['auth', 'me'] as const
export const fetchMe = () => api.json<Me>(ME_PATH)

// The /cms admin APIs, typed from the backend's Swagger, through this app's
// proxy. Only /cms paths: the proxy refuses anything else.
type CmsPaths = { [P in keyof paths as P extends `/cms/${string}` ? P : never]: paths[P] }

export const cms = createClient<CmsPaths>({
  baseUrl: '/api/backend',
  fetch: (request) => api.fetch(request),
})

/**
 * A `cms` call's data, or an ApiError carrying the backend's own message, so
 * screens show why it refused rather than a guess (CLAUDE.md).
 */
export async function unwrap<T>(
  call: Promise<{ data?: T; error?: unknown; response: Response }>,
): Promise<T> {
  const { data, error, response } = await call
  if (!response.ok) {
    throw new ApiError(response.status, messageOf(error, response.statusText), error)
  }
  return data as T
}
