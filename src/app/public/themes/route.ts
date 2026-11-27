import { json } from '@/wire/http'
import { payload } from '@/wire/read'
import { themeDto } from '@/wire/site'

export const dynamic = 'force-dynamic'

export async function GET() {
  const p = await payload()
  const { docs } = await p.find({ collection: 'themes', pagination: false, sort: 'legacyId', overrideAccess: true })
  return json(docs.map(themeDto))
}
