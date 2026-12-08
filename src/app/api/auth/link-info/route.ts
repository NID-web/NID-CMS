import { NextResponse } from 'next/server'
import type { components } from '@/lib/api/schema'
import { publicBackend } from '@/server/backend'
import { apiHandler, badRequest, readJsonObject, relayError } from '@/server/respond'

// cms-access-and-workflow.md §3 D, step 1. No session: anyone holding the link
// may ask who it is for. The token is a key to the account, so it is never logged.
export const POST = apiHandler(async (request) => {
  const body = await readJsonObject(request)
  if (!body) return badRequest()

  const { data, error, response } = await publicBackend().POST('/auth/link-info', {
    body: body as components['schemas']['LinkTokenDto'],
  })
  if (!data) return relayError(response, error)
  return NextResponse.json(data)
})
