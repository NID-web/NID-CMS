import 'server-only'

import { cookies } from 'next/headers'
import createClient from 'openapi-fetch'
import type { paths } from '@/lib/api/schema'
import { ACCESS_COOKIE } from '@/lib/session-cookies'

/** The backend could not be reached at all (DNS, refused, timeout). */
export class BackendUnreachableError extends Error {
  constructor(cause: unknown) {
    super('The NID backend could not be reached.', { cause })
    this.name = 'BackendUnreachableError'
  }
}

export function backendBaseUrl(): string {
  const url = process.env.NID_API_URL
  if (!url) throw new Error('NID_API_URL is not set. Copy .env.example to .env.')
  return url.replace(/\/+$/, '')
}

/** fetch, with network failures turned into BackendUnreachableError so handlers can answer 502. */
export async function backendFetch(input: Request | string, init?: RequestInit): Promise<Response> {
  try {
    return await fetch(input, { cache: 'no-store', ...init })
  } catch (error) {
    throw new BackendUnreachableError(error)
  }
}

function client(accessToken: string | undefined) {
  return createClient<paths>({
    baseUrl: backendBaseUrl(),
    headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined,
    fetch: (request) => backendFetch(request),
  })
}

/**
 * The backend as the logged-in user: adds the bearer token from this request's
 * nid_at cookie. It never refreshes. Parallel requests can run in separate
 * serverless instances, and two of them refreshing with the same token would
 * look like theft and end every session (cms-access-and-workflow.md §3 E).
 * Refreshing is the browser's job, through /api/auth/refresh.
 */
export async function backend() {
  const token = (await cookies()).get(ACCESS_COOKIE)?.value
  return client(token)
}

/** The backend without a user: login, refresh, logout and the set-password link. */
export function publicBackend() {
  return client(undefined)
}
