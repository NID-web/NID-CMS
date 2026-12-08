import { NextResponse } from 'next/server'
import type { components } from '@/lib/api/schema'
import { backend } from '@/server/backend'
import { apiHandler, badRequest, readJsonObject, relayError } from '@/server/respond'
import { setSessionCookies } from '@/server/session'

// cms-access-and-workflow.md §3 C: success ends every other session and
// returns a fresh pair for this one, which replaces the cookies.
export const POST = apiHandler(async (request) => {
  const body = await readJsonObject(request)
  if (!body) return badRequest()

  // The backend validates the body (8–72 characters, §3); we only pass it on.
  const client = await backend()
  const { data, error, response } = await client.POST('/auth/change-password', {
    body: body as components['schemas']['ChangePasswordDto'],
  })
  if (!data) return relayError(response, error)

  const res = NextResponse.json({ mustChangePassword: data.mustChangePassword })
  setSessionCookies(res, data)
  return res
})
