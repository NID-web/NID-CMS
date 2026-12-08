import { NextResponse } from 'next/server'
import { backend } from '@/server/backend'
import { apiHandler, relayError } from '@/server/respond'

// cms-access-and-workflow.md §3 B. Allowed even while mustChangePassword is
// true, which is how the browser finds out it must go to the change-password
// screen when it reopens the CMS.
export const GET = apiHandler(async () => {
  const client = await backend()
  const { data, error, response } = await client.GET('/auth/me')
  if (!data) return relayError(response, error)
  return NextResponse.json(data)
})
