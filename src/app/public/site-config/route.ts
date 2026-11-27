import { json } from '@/wire/http'
import { payload } from '@/wire/read'
import { themeDto } from '@/wire/site'
import type { SiteConfigResponseDto } from '@/wire/dto'

export const dynamic = 'force-dynamic'

export async function GET() {
  const p = await payload()
  const [settings, themes] = await Promise.all([
    p.find({ collection: 'site-settings', pagination: false, sort: 'key', overrideAccess: true }),
    // The legacy data has two active themes (Peacock and Default); its
    // site-config sends the first by id, so this does too.
    p.find({ collection: 'themes', where: { isActive: { equals: true } }, sort: ['legacyId', 'id'], limit: 1, overrideAccess: true }),
  ])
  const body: SiteConfigResponseDto = {
    settings: settings.docs.map((s) => ({ key: s.key, group: s.group ?? null, valueType: s.valueType, value: s.value })),
    theme: themes.docs[0] ? themeDto(themes.docs[0]) : null,
  }
  return json(body)
}
