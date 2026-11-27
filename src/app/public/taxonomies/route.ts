import { json } from '@/wire/http'
import { payload } from '@/wire/read'
import type { TaxonomyDto } from '@/wire/dto'

export const dynamic = 'force-dynamic'

export async function GET() {
  const p = await payload()
  const [taxonomies, terms] = await Promise.all([
    p.find({ collection: 'taxonomies', pagination: false, depth: 0, sort: 'id', overrideAccess: true }),
    // In the order they were made, as the legacy API sends them (not by name).
    p.find({ collection: 'terms', pagination: false, depth: 0, sort: 'id', overrideAccess: true }),
  ])
  const body: TaxonomyDto[] = taxonomies.docs.map((t) => ({
    key: t.key,
    name: t.name,
    terms: terms.docs.filter((term) => term.taxonomy === t.id).map((term) => ({ slug: term.slug, name: term.name })),
  }))
  return json(body)
}
