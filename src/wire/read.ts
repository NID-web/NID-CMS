import config from '@payload-config'
import { getPayload, type Where } from 'payload'
import { navigation, type SerialiseContext } from './serialise'

// The one way the /public routes read the database: published rows only,
// with access overridden. Payload's own REST API stays closed to anyone not
// signed in (src/access.ts), so what is public is exactly what these
// functions return.

export const PUBLISHED: Where = { _status: { equals: 'published' } }

export const payload = () => getPayload({ config })

export async function serialiseContext(): Promise<SerialiseContext> {
  const p = await payload()
  return {
    serverURL: process.env.PUBLIC_SERVER_URL || '',
    latestOfType: async (contentType, limit, featuredOnly) =>
      (
        await p.find({
          collection: 'content',
          where: {
            and: [
              PUBLISHED,
              { contentType: { equals: contentType } },
              ...(featuredOnly ? [{ isFeatured: { equals: true } }] : []),
            ],
          },
          sort: ['-publishedAt', 'legacyId', 'id'],
          limit,
          depth: 1,
          overrideAccess: true,
        })
      ).docs,
  }
}

export async function pageNavigation() {
  const p = await payload()
  const global = await p.findGlobal({ slug: 'navigation', depth: 0, overrideAccess: true })
  return navigation(global)
}
