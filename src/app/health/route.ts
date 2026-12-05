import { json } from '@/wire/http'
import { payload } from '@/wire/read'

export const dynamic = 'force-dynamic'

// GET /health: 200 when the database answers.
export async function GET() {
  try {
    const p = await payload()
    await p.count({ collection: 'content', overrideAccess: true })
    return json({ status: 'ok' })
  } catch {
    return json({ status: 'error', database: 'unreachable' }, 503)
  }
}
