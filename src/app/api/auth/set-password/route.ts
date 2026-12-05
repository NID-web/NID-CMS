import { NextResponse } from 'next/server'
import type { components } from '@/lib/api/schema'
import { publicBackend } from '@/server/backend'
import { apiHandler, badRequest, readJsonObject, relayError } from '@/server/respond'

// cms-access-and-workflow.md §3 D, step 2. The backend ends the account's
// sessions, but this browser's cookies are left alone: they may belong to
// someone else, such as the admin who made the link testing it.
export const POST = apiHandler(async (request) => {
  const body = await readJsonObject(request)
  if (!body) return badRequest()

  const { error, response } = await publicBackend().POST('/auth/set-password', {
    body: body as components['schemas']['SetPasswordDto'],
  })
  if (!response.ok) return relayError(response, error)
  return new NextResponse(null, { status: 204 })
})
