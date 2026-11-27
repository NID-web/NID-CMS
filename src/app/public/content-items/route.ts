import type { Where } from 'payload'
import { LIST_SORTS } from '@/content/types'
import { error, json } from '@/wire/http'
import { payload, PUBLISHED, serialiseContext } from '@/wire/read'
import { cardRef } from '@/wire/serialise'
import type { CardRefDto, ContentListResponseDto } from '@/wire/dto'

export const dynamic = 'force-dynamic'

// GET /public/content-items?contentType=&page=&limit=&sort=&isFeatured=&taxonomyTermSlug=
// Validation and its messages follow the legacy API (class-validator), because
// x-website's build logs quote them.
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams
  const contentType = q.get('contentType')?.trim() ?? ''
  const page = Number(q.get('page') ?? 1)
  const limit = Number(q.get('limit') ?? 12)
  const sort = q.get('sort') ?? 'publishedAt:desc'
  const problems: string[] = []
  if (!contentType) problems.push('contentType should not be empty', 'contentType must be a string')
  if (!Number.isInteger(page) || page < 1) problems.push('page must not be less than 1')
  if (!Number.isInteger(limit) || limit < 1) problems.push('limit must not be less than 1')
  if (limit > 50) problems.push('limit must not be greater than 50')
  if (!(LIST_SORTS as readonly string[]).includes(sort)) {
    problems.push(`sort must be one of the following values: ${LIST_SORTS.join(', ')}`)
  }
  if (problems.length) return error(400, problems)

  const and: Where[] = [PUBLISHED, { contentType: { equals: contentType } }]
  const featured = q.get('isFeatured')
  if (featured === 'true' || featured === 'false') and.push({ isFeatured: { equals: featured === 'true' } })
  const term = q.get('taxonomyTermSlug')?.trim()
  if (term) and.push({ 'taxonomyTerms.slug': { equals: term } })

  const [field, dir] = sort.split(':')
  const p = await payload()
  const res = await p.find({
    collection: 'content',
    where: { and },
    // Ties (a calendar's events share one publishedAt) break by id, ascending,
    // as in the legacy API.
    sort: [dir === 'desc' ? `-${field}` : field, 'legacyId', 'id'],
    page,
    limit,
    depth: 1,
    overrideAccess: true,
  })
  const ctx = await serialiseContext()
  const body: ContentListResponseDto = {
    items: res.docs.map((d) => cardRef(d, ctx)).filter((c): c is CardRefDto => c !== null),
    pagination: { page, limit, total: res.totalDocs, totalPages: res.totalDocs === 0 ? 0 : res.totalPages },
  }
  return json(body)
}
