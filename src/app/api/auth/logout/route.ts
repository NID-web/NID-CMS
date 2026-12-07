import { NextResponse } from 'next/server'
import { REFRESH_COOKIE } from '@/lib/session-cookies'
import { publicBackend } from '@/server/backend'
import { refreshGrace } from '@/server/refresh-grace'
import { apiHandler } from '@/server/respond'
import { clearSessionCookies } from '@/server/session'

// cms-access-and-workflow.md §3 F. Logging out must always work from the
// user's side, so the backend's answer (or silence) never stops the cookies
// being cleared.
export const POST = apiHandler(async (request) => {
  const refreshToken = request.cookies.get(REFRESH_COOKIE)?.value
  if (refreshToken) {
    // A reload right after a refresh must not bring this session back.
    refreshGrace.forget(refreshToken)
    try {
      await publicBackend().POST('/auth/logout', { body: { refreshToken } })
    } catch {
      // Unreachable backend: the refresh token stays valid there until it
      // expires, but this browser no longer holds it.
    }
  }
  const res = new NextResponse(null, { status: 204 })
  clearSessionCookies(res)
  return res
})
