import { NextResponse } from 'next/server'
import { REFRESH_COOKIE } from '@/lib/session-cookies'
import { publicBackend } from '@/server/backend'
import { apiHandler, relayError } from '@/server/respond'
import { clearSessionCookies, setSessionCookies } from '@/server/session'

// cms-access-and-workflow.md §3 E. The browser client makes sure only one of
// these runs at a time, across tabs too: the backend treats a reused refresh
// token as theft and ends all of the user's sessions.
export const POST = apiHandler(async (request) => {
  const refreshToken = request.cookies.get(REFRESH_COOKIE)?.value
  if (!refreshToken) return sessionOver({ message: 'Not logged in.' })

  const { data, error, response } = await publicBackend().POST('/auth/refresh', {
    body: { refreshToken },
  })
  // §3 E: a 401 here means the session is over.
  if (response.status === 401) return sessionOver(error)
  // Anything else (a 5xx, a rate limit) leaves the session alone: the refresh
  // token wasn't used, so the browser may try again later.
  if (!data) return relayError(response, error)

  const res = NextResponse.json({ mustChangePassword: data.mustChangePassword })
  setSessionCookies(res, data)
  return res
})

function sessionOver(error: unknown) {
  const res = NextResponse.json(
    error && typeof error === 'object' ? error : { message: 'Session expired.' },
    { status: 401 },
  )
  clearSessionCookies(res)
  return res
}
