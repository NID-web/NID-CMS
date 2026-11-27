import { error, json } from '@/wire/http'
import { pageNavigation, payload, PUBLISHED, serialiseContext } from '@/wire/read'
import { contentDetail } from '@/wire/serialise'

export const dynamic = 'force-dynamic'

// GET /public/content/{slug}. `?locale=` is accepted and ignored: the site is
// English only (x-website sends ?locale=en on home).
export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const p = await payload()
  const { docs } = await p.find({
    collection: 'content',
    where: { and: [PUBLISHED, { slug: { equals: slug } }] },
    limit: 1,
    depth: 2,
    overrideAccess: true,
  })
  if (!docs[0]) return error(404, `Content with slug "${slug}" not found`)
  const [nav, ctx] = await Promise.all([pageNavigation(), serialiseContext()])
  return json(await contentDetail(docs[0], nav, ctx))
}
