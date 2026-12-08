import { NextResponse } from 'next/server'
import type { components } from '@/lib/api/schema'
import { publicBackend } from '@/server/backend'
import { apiHandler, badRequest, readJsonObject, relayError } from '@/server/respond'
import { setSessionCookies } from '@/server/session'

// cms-access-and-workflow.md §3 A. The tokens go into cookies; the browser
// only learns whether it must change its password first.
export const POST = apiHandler(async (request) => {
  const body = await readJsonObject(request)
  if (!body) return badRequest()

  // The backend validates the body; we only pass it on.
  const { data, error, response } = await publicBackend().POST('/auth/login', {
    body: body as components['schemas']['LoginDto'],
  })
  if (!data) return relayError(response, error)

  const res = NextResponse.json({ mustChangePassword: data.mustChangePassword })
  setSessionCookies(res, data)
  return res
})
