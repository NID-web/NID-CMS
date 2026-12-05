import { json } from '@/wire/http'
import { docWireId } from '@/wire/ids'
import { payload } from '@/wire/read'
import type { ContactDetailDto } from '@/wire/dto'

export const dynamic = 'force-dynamic'

export async function GET() {
  const p = await payload()
  const { docs } = await p.find({ collection: 'contact-details', pagination: false, sort: 'orderIndex', overrideAccess: true })
  const body: ContactDetailDto[] = docs.map((c) => ({
    id: docWireId(c),
    label: c.label,
    type: c.type,
    value: c.value,
    orderIndex: c.orderIndex,
  }))
  return json(body)
}
