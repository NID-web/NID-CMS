import { NextResponse } from 'next/server'
import { ACCESS_COOKIE } from '@/lib/session-cookies'
import { apiHandler } from '@/server/respond'

// TEMPORARY, for /dev/session; removed with it in prompt 3. Drops the access
// token so the next call gets a 401 and has to refresh, as it would after
// 15 minutes. nid_at_exp is left alone, so this exercises the reactive path.
export const POST = apiHandler(async () => {
  if (process.env.NODE_ENV === 'production') {
    return NextResponse.json({ message: 'Not found.' }, { status: 404 })
  }
  const res = new NextResponse(null, { status: 204 })
  res.cookies.set(ACCESS_COOKIE, '', { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 0 })
  return res
})
