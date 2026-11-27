// The public API's response shapes, copied from the legacy CMS's OpenAPI
// document (nidapi.smartdiner.co/api/docs-json, read 27 Nov 2026). This is the
// contract with x-website: its src/lib/api/types.ts guards read these fields,
// and its page adapter turns them into design/tokens/content-model.ts. Change a
// field here only together with the front end.
//
// Nullable fields are sent as null, never omitted: the legacy API sends them,
// and the parity check (scripts/parity.mjs) compares key for key.

export interface ContentTypeRefDto {
  key: string
  displayName: string
}

export interface MediaRefDto {
  /** A string: legacy ids are cuids, and x-website refuses images by id. */
  id: string
  url: string
  altText: string | null
  title: string | null
  caption: string | null
  mimeType: string
  // Not sent by the legacy API. x-website's types.ts already reads them.
  credit?: string | null
  widthPx?: number | null
  heightPx?: number | null
  focalPoint?: { x: number; y: number } | null
}

export interface TemplateRefDto {
  id: number
  name: string
}

export interface SeoMetaDto {
  metaTitle: string | null
  metaDescription: string | null
  keywords: string | null
  canonicalUrl: string | null
  ogTitle: string | null
  ogDescription: string | null
  ogImage: MediaRefDto | null
  isIndexed: boolean
  isFollowed: boolean
}

export interface ContactRefDto {
  label: string
  type: 'EMAIL' | 'PHONE'
  value: string
  personName: string | null
}

export interface CardEventDateDto {
  startDate: string
  endDate: string | null
  venue: string | null
}

export interface CardRefDto {
  id: number
  slug: string
  title: string
  heroText: string | null
  thumbnail: MediaRefDto | null
  contentType: ContentTypeRefDto
  publishedAt: string | null
  eventDates: CardEventDateDto[] | null
}

export type BlockType = 'TEXT' | 'IMAGE' | 'VIDEO' | 'CONTENT_REFERENCE' | 'LINK'

export interface SectionContentBlockDto {
  id: number
  blockType: BlockType
  orderIndex: number
  /** HTML for TEXT; the label for LINK. */
  text: string | null
  media: MediaRefDto | null
  referencedItem: CardRefDto | null
  url: string | null
}

export interface SectionDto {
  id: number
  title: string | null
  orderIndex: number
  type: 'SPECIFIC' | 'STRUCTURED'
  blocks: SectionContentBlockDto[] | null
  structuredContentType: ContentTypeRefDto | null
  structuredMode: 'CURATED' | 'DYNAMIC' | null
  items: CardRefDto[] | null
}

export interface NavigationItemDto {
  id: number
  label: string
  slug: string
  orderIndex: number
  children: NavigationItemDto[]
}

export interface PageNavigationDto {
  header: NavigationItemDto[]
  footer: NavigationItemDto[]
}

export interface ContentDetailResponseDto {
  id: number
  slug: string
  title: string
  heroText: string | null
  contentType: ContentTypeRefDto
  thumbnail: MediaRefDto | null
  hero: MediaRefDto[]
  publishedAt: string | null
  template: TemplateRefDto | null
  detail: Record<string, unknown> | null
  seo: SeoMetaDto | null
  contacts: ContactRefDto[]
  sections: SectionDto[]
  navigation: PageNavigationDto
}

export interface PaginationMetaDto {
  page: number
  limit: number
  total: number
  totalPages: number
}

export interface ContentListResponseDto {
  items: CardRefDto[]
  pagination: PaginationMetaDto
}

export interface TaxonomyTermDto {
  slug: string
  name: string
}

export interface TaxonomyDto {
  key: string
  name: string
  terms: TaxonomyTermDto[]
}

export interface CollaboratorDto {
  id: number
  slug: string
  name: string
  logo: MediaRefDto | null
  websiteUrl: string | null
}

export interface ContactDetailDto {
  id: number
  label: string
  type: 'EMAIL' | 'PHONE'
  value: string
  orderIndex: number
}

export interface SiteSettingDto {
  key: string
  group: string | null
  valueType: 'STRING' | 'NUMBER' | 'BOOLEAN' | 'JSON'
  value: unknown
}

export interface ThemeDto {
  id: number
  name: string
  isActive: boolean
  description: string | null
  colour1: string
  colour2: string
  colour3: string
  colour4: string
  colour5: string
  motif1: string
  motif2: string
  motif3: string
}

export interface SiteConfigResponseDto {
  settings: SiteSettingDto[]
  theme: ThemeDto | null
}
