import { json } from '@/wire/http'
import { docWireId } from '@/wire/ids'
import { payload } from '@/wire/read'
import { mediaRef } from '@/wire/serialise'
import type { CollaboratorDto } from '@/wire/dto'

export const dynamic = 'force-dynamic'

export async function GET() {
  const p = await payload()
  const { docs } = await p.find({ collection: 'collaborators', pagination: false, depth: 1, sort: ['legacyId', 'id'], overrideAccess: true })
  const ctx = { serverURL: process.env.PUBLIC_SERVER_URL || '' }
  const body: CollaboratorDto[] = docs.map((c) => ({
    id: docWireId(c),
    slug: c.slug,
    name: c.name,
    logo: mediaRef(c.logo, ctx),
    websiteUrl: c.websiteUrl ?? null,
  }))
  return json(body)
}
