import { DETAIL_SPEC, detailGroupName } from '@/content/detail'
import { lexicalToInlineHTML } from '@/content/richtext'
import { contentTypeRef, templateRef } from '@/content/types'
import type {
  CardEventDateDto,
  CardRefDto,
  ContactRefDto,
  ContentDetailResponseDto,
  MediaRefDto,
  NavigationItemDto,
  PageNavigationDto,
  SectionContentBlockDto,
  SectionDto,
  SeoMetaDto,
} from './dto'
import { docWireId, mediaWireId, rowWireId } from './ids'

// Payload documents → the legacy wire format (dto.ts). Pure functions over
// already-populated documents: the routes fetch at depth 2 (a document → a
// related card → its thumbnail), and a relation that arrives unpopulated (a
// bare id: deleted, or a draft the public may not see) is dropped, never sent
// half-built.

type Doc = Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any

const populated = (v: unknown): v is Doc => typeof v === 'object' && v !== null && 'id' in v
const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v : null)

export interface SerialiseContext {
  /** This server's origin, for media stored locally (`/api/media/file/…`). */
  serverURL: string
  /** Cards for a DYNAMIC section: the latest published of a type. */
  latestOfType: (contentType: string, limit: number, featuredOnly: boolean) => Promise<Doc[]>
}

export function mediaRef(m: unknown, ctx: Pick<SerialiseContext, 'serverURL'>): MediaRefDto | null {
  if (!populated(m) || typeof m.url !== 'string') return null
  const url = /^https?:\/\//.test(m.url) ? m.url : `${ctx.serverURL.replace(/\/$/, '')}${m.url}`
  const hasFocal = typeof m.focalX === 'number' && typeof m.focalY === 'number'
  return {
    id: mediaWireId(m as { id: number; legacyId?: string | null }),
    url,
    altText: str(m.alt),
    title: str(m.title),
    caption: str(m.caption),
    mimeType: m.mimeType ?? 'application/octet-stream',
    credit: str(m.credit),
    widthPx: typeof m.width === 'number' ? m.width : null,
    heightPx: typeof m.height === 'number' ? m.height : null,
    // Payload keeps the focal point in percent; the wire format in 0–1 (§8.1).
    focalPoint: hasFocal ? { x: m.focalX / 100, y: m.focalY / 100 } : null,
  }
}

function eventDates(doc: Doc): CardEventDateDto[] | null {
  if (doc.contentType !== 'event') return null
  const schedules = (doc[detailGroupName('event')]?.schedules ?? []) as Doc[]
  return schedules.map((s) => ({ startDate: s.startDate, endDate: str(s.endDate), venue: str(s.venue) }))
}

export function cardRef(doc: unknown, ctx: Pick<SerialiseContext, 'serverURL'>): CardRefDto | null {
  if (!populated(doc) || typeof doc.slug !== 'string') return null
  return {
    id: docWireId(doc as { id: number; legacyId?: number | null }),
    slug: doc.slug,
    title: doc.title ?? '',
    heroText: str(doc.heroText),
    thumbnail: mediaRef(doc.thumbnail, ctx),
    contentType: contentTypeRef(doc.contentType),
    publishedAt: str(doc.publishedAt),
    eventDates: eventDates(doc),
  }
}

const cardList = (v: unknown, ctx: Pick<SerialiseContext, 'serverURL'>) =>
  (Array.isArray(v) ? v : []).map((d) => cardRef(d, ctx)).filter((c): c is CardRefDto => c !== null)

function block(b: Doc, index: number, ctx: SerialiseContext): SectionContentBlockDto | null {
  const base = { id: rowWireId(b), orderIndex: index + 1, text: null, media: null, referencedItem: null, url: null }
  switch (b.blockType) {
    case 'text':
      return { ...base, blockType: 'TEXT', text: lexicalToInlineHTML(b.body) }
    case 'image':
      return { ...base, blockType: 'IMAGE', media: mediaRef(b.media, ctx) }
    case 'video':
      return { ...base, blockType: 'VIDEO', media: mediaRef(b.media, ctx), url: str(b.url) }
    case 'reference': {
      const item = cardRef(b.item, ctx)
      return item ? { ...base, blockType: 'CONTENT_REFERENCE', referencedItem: item } : null
    }
    case 'link':
      return {
        ...base,
        blockType: 'LINK',
        text: str(b.label),
        url: str(b.url),
        media: mediaRef(b.media, ctx),
        referencedItem: cardRef(b.item, ctx),
      }
    default:
      return null
  }
}

// orderIndex is the position, 1-based. The legacy CMS stored it, with gaps and
// ties; here the editor's drag order is the order, so ties cannot happen.
async function section(s: Doc, index: number, ctx: SerialiseContext): Promise<SectionDto> {
  const base = { id: rowWireId(s), title: str(s.title), orderIndex: index + 1 }
  if (s.type === 'STRUCTURED') {
    const items =
      s.structuredMode === 'DYNAMIC' && s.structuredContentType
        ? cardList(await ctx.latestOfType(s.structuredContentType, s.dynamicLimit ?? 12, Boolean(s.dynamicFeaturedOnly)), ctx)
        : cardList(s.items, ctx)
    return {
      ...base,
      type: 'STRUCTURED',
      blocks: null,
      structuredContentType: s.structuredContentType ? contentTypeRef(s.structuredContentType) : null,
      structuredMode: s.structuredMode ?? 'CURATED',
      items,
    }
  }
  const blocks = ((s.blocks ?? []) as Doc[])
    .map((b, i) => block(b, i, ctx))
    .filter((b): b is SectionContentBlockDto => b !== null)
  return { ...base, type: 'SPECIFIC', blocks, structuredContentType: null, structuredMode: null, items: null }
}

export function detail(doc: Doc, ctx: Pick<SerialiseContext, 'serverURL'>): Record<string, unknown> | null {
  const spec = DETAIL_SPEC[doc.contentType as keyof typeof DETAIL_SPEC]
  const extra = doc.detailExtra && typeof doc.detailExtra === 'object' ? (doc.detailExtra as Doc) : {}
  if (!spec) return Object.keys(extra).length ? extra : null
  const group = (doc[detailGroupName(doc.contentType)] ?? {}) as Doc
  // The legacy API sends null for a record with no detail row, and the row
  // (every field null) for one that has it; people have both. Emptiness can't
  // tell them apart, so the importer records which it was (`hasDetail`).
  if (doc.hasDetail === false) return null
  const out: Record<string, unknown> = { contentItemId: docWireId(doc as { id: number }), ...extra }
  for (const f of spec) {
    const v = group[f.name]
    switch (f.kind) {
      case 'card':
        out[f.name] = cardRef(v, ctx)
        break
      case 'cards':
        out[f.name] = cardList(v, ctx)
        break
      case 'cardId':
        out[f.name] = populated(v) ? docWireId(v as { id: number }) : null
        break
      case 'schedules':
        out[f.name] = ((v ?? []) as Doc[]).map((s) => ({
          campus: cardRef(s.campus, ctx),
          venue: str(s.venue),
          startDate: s.startDate,
          endDate: str(s.endDate),
        }))
        break
      default:
        out[f.name] = v ?? null
    }
  }
  return out
}

// The legacy API sends `seo: null` for a document with no SEO record, and an
// object otherwise. Here the group always exists, so "nothing set" (every text
// empty, no image, both flags at their defaults) is sent as null.
function seo(s: Doc | undefined, ctx: Pick<SerialiseContext, 'serverURL'>): SeoMetaDto | null {
  if (!s) return null
  const texts = ['metaTitle', 'metaDescription', 'keywords', 'canonicalUrl', 'ogTitle', 'ogDescription']
  if (texts.every((k) => !str(s[k])) && !s.ogImage && s.isIndexed !== false && s.isFollowed !== false) return null
  return {
    metaTitle: str(s.metaTitle),
    metaDescription: str(s.metaDescription),
    keywords: str(s.keywords),
    canonicalUrl: str(s.canonicalUrl),
    ogTitle: str(s.ogTitle),
    ogDescription: str(s.ogDescription),
    ogImage: mediaRef(s.ogImage, ctx),
    isIndexed: s.isIndexed !== false,
    isFollowed: s.isFollowed !== false,
  }
}

export function navItems(rows: unknown): NavigationItemDto[] {
  return ((Array.isArray(rows) ? rows : []) as Doc[]).map((r, i) => ({
    id: rowWireId(r),
    label: r.label,
    slug: r.slug,
    orderIndex: i + 1,
    children: navItems(r.children ?? r.grandchildren),
  }))
}

export function navigation(global: Doc | null): PageNavigationDto {
  return { header: navItems(global?.header), footer: navItems(global?.footer) }
}

export async function contentDetail(
  doc: Doc,
  nav: PageNavigationDto,
  ctx: SerialiseContext,
): Promise<ContentDetailResponseDto> {
  const sections = await Promise.all(((doc.sections ?? []) as Doc[]).map((s, i) => section(s, i, ctx)))
  return {
    id: docWireId(doc as { id: number }),
    slug: doc.slug,
    title: doc.title ?? '',
    heroText: str(doc.heroText),
    contentType: contentTypeRef(doc.contentType),
    thumbnail: mediaRef(doc.thumbnail, ctx),
    hero: ((doc.hero ?? []) as unknown[]).map((m) => mediaRef(m, ctx)).filter((m): m is MediaRefDto => m !== null),
    publishedAt: str(doc.publishedAt),
    template: templateRef(doc.template ? Number(doc.template) : null),
    detail: detail(doc, ctx),
    seo: seo(doc.seo, ctx),
    contacts: ((doc.contacts ?? []) as Doc[]).map(
      (c): ContactRefDto => ({ label: c.label, type: c.type, value: c.value, personName: str(c.personName) }),
    ),
    sections,
    navigation: nav,
  }
}
