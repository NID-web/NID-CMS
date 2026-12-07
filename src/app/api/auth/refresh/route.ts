import { NextResponse } from 'next/server'
import { REFRESH_COOKIE } from '@/lib/session-cookies'
import { publicBackend } from '@/server/backend'
import { refreshGrace, type RefreshResult } from '@/server/refresh-grace'
import { apiHandler } from '@/server/respond'
import { clearSessionCookies, setSessionCookies } from '@/server/session'

// cms-access-and-workflow.md §3 E. The browser client makes sure only one of
// these runs at a time, across tabs too: the backend treats a reused refresh
// token as theft and ends all of the user's sessions. A refresh whose answer
// was lost to a reload is caught by refreshGrace (see server/refresh-grace.ts).
export const POST = apiHandler(async (request) => {
  const refreshToken = request.cookies.get(REFRESH_COOKIE)?.value
  if (!refreshToken) return sessionOver({ message: 'Not logged in.' })

  const outcome = await refreshGrace.refresh(refreshToken, () => callBackend(refreshToken))
  if (!outcome.ok) {
    // §3 E: a 401 here means the session is over.
    if (outcome.status === 401) return sessionOver(outcome.error)
    // Anything else (a 5xx, a rate limit) leaves the session alone: the
    // refresh token wasn't used, so the browser may try again later.
    return NextResponse.json(
      outcome.error && typeof outcome.error === 'object'
        ? outcome.error
        : { message: outcome.statusText },
      { status: outcome.status },
    )
  }

  const res = NextResponse.json({ mustChangePassword: outcome.tokens.mustChangePassword })
  setSessionCookies(res, outcome.tokens)
  return res
})

async function callBackend(refreshToken: string): Promise<RefreshResult> {
  const { data, error, response } = await publicBackend().POST('/auth/refresh', {
    body: { refreshToken },
  })
  return data
    ? { ok: true, tokens: data }
    : { ok: false, status: response.status, error, statusText: response.statusText }
}

function sessionOver(error: unknown) {
  const res = NextResponse.json(
    error && typeof error === 'object' ? error : { message: 'Session expired.' },
    { status: 401 },
  )
  clearSessionCookies(res)
  return res
}
