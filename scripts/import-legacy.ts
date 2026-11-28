/* eslint-disable @typescript-eslint/no-explicit-any */
// Copies the legacy CMS (nidapi.smartdiner.co) into this one: every content
// record, every file, the menus, contacts, settings, themes, collaborators and
// taxonomies. Idempotent: rows are matched on their legacy id (or slug, key),
// so it can run again until the switch-over. Run: npm run import:legacy
//
// Everything is imported as published, because everything the legacy public
// API serves is live. Rules an editor's save must pass (src/content/validation)
// are skipped here (req.context.legacyImport): legacy content predates them,
// and refusing it would drop live pages. Nothing here triggers a site rebuild.
import { getPayload } from 'payload'
import config from '../src/payload.config'
import { DETAIL_SPEC, detailGroupName } from '../src/content/detail'
import { inlineHTMLToLexical } from '../src/content/richtext'
import { CONTENT_TYPES, TEMPLATES } from '../src/content/types'
import { CACHE_DIR, legacyFile, legacyGet } from './legacy'
import fs from 'node:fs/promises'
import path from 'node:path'

type Doc = Record<string, any>
type Card = { id: number; slug: string; contentType: { key: string } }
type MediaRef = { id: string; url: string; altText: string | null; title: string | null; caption: string | null; mimeType: string }

// A fresh object per call, never one shared: Payload hands it to hooks as
// req.context, and the Blob storage plugin sets req.context.skipCloudStorage
// after its first upload. Shared, that flag silently skipped every later
// upload: the first production import (28 Nov 2026) put 1 of 296 files in
// Blob and saved the rest as records pointing at nothing.
const context = () => ({ legacyImport: true })
const payload = await getPayload({ config })
const log = (...a: unknown[]) => console.info('[import]', ...a)
const warnings: string[] = []
const warn = (w: string) => {
  warnings.push(w)
  console.warn('[import] !', w)
}

const isMedia = (v: any): v is MediaRef => v && typeof v === 'object' && typeof v.mimeType === 'string' && typeof v.url === 'string'
const isCard = (v: any): v is Card => v && typeof v === 'object' && typeof v.slug === 'string' && v.contentType?.key

// ── 1. Discover every document ───────────────────────────────────────────────
const legacyTypes = (await legacyGet<{ key: string }[]>('/public/content-types')) ?? []
const known = new Set(CONTENT_TYPES.map((t) => t.key as string))
for (const t of legacyTypes) if (!known.has(t.key)) warn(`content type "${t.key}" is not in src/content/types.ts; its records are skipped`)

const orderIndex = new Map<string, number>() // slug → position in orderIndex:asc
const featured = new Set<string>()
const slugs = new Set<string>(['home'])

for (const { key } of CONTENT_TYPES) {
  for (let page = 1; ; page++) {
    const res = await legacyGet<{ items: Card[]; pagination: { totalPages: number } }>(
      `/public/content-items?contentType=${key}&limit=50&page=${page}&sort=orderIndex:asc`,
    )
    res?.items.forEach((c, i) => {
      slugs.add(c.slug)
      orderIndex.set(c.slug, (page - 1) * 50 + i + 1)
    })
    if (!res || page >= res.pagination.totalPages) break
  }
  const f = await legacyGet<{ items: Card[] }>(`/public/content-items?contentType=${key}&isFeatured=true&limit=50`)
  f?.items.forEach((c) => featured.add(c.slug))
}

// Menu items name slugs too; most are documents, a few are not (warned below).
const walkNav = (items: Doc[] | null | undefined): void =>
  items?.forEach((n) => {
    slugs.add(n.slug)
    walkNav(n.children)
  })
walkNav(await legacyGet<Doc[]>('/public/navigation/header'))
walkNav(await legacyGet<Doc[]>('/public/navigation/footer'))

const docs = new Map<string, Doc>()
const queue = [...slugs]
const walk = (v: any, visit: (x: any) => void) => {
  if (Array.isArray(v)) v.forEach((x) => walk(x, visit))
  else if (v && typeof v === 'object') {
    visit(v)
    Object.values(v).forEach((x) => walk(x, visit))
  }
}
let navigation: Doc | null = null
while (queue.length) {
  const slug = queue.shift()!
  if (docs.has(slug)) continue
  const doc = await legacyGet<Doc>(`/public/content/${encodeURIComponent(slug)}`, { allow404: true })
  if (!doc) {
    warn(`/public/content/${slug} is 404 (listed or referenced, but not served)`)
    continue
  }
  if (!known.has(doc.contentType?.key)) continue
  docs.set(slug, doc)
  navigation ??= doc.navigation
  // A referenced record is imported even when no list shows it.
  walk({ ...doc, navigation: null }, (x) => {
    if (isCard(x) && !docs.has(x.slug)) queue.push(x.slug)
  })
}
log(`${docs.size} documents read`)

// ── 2. Media ─────────────────────────────────────────────────────────────────
const collaborators = (await legacyGet<Doc[]>('/public/collaborators')) ?? []
const mediaRefs = new Map<string, MediaRef>()
walk([...docs.values(), collaborators], (x) => {
  if (isMedia(x) && !mediaRefs.has(x.id)) mediaRefs.set(x.id, x)
})

const mediaId = new Map<string, number>() // legacy media id → payload id
const missingFiles: string[] = [] // legacy media ids whose file the legacy server 404s
for (const m of mediaRefs.values()) {
  const existing = (await payload.find({ collection: 'media', where: { legacyId: { equals: m.id } }, limit: 1, depth: 0 })).docs[0]
  // A record whose file is in storage is done. One whose absolute (Blob) URL
  // doesn't answer gets its file uploaded again, into the same record, so the
  // content pointing at it keeps working. Local URLs are relative: not checked.
  const stored = existing && (!existing.url?.startsWith('http') || (await fetch(existing.url, { method: 'HEAD' })).ok)
  if (existing && stored) {
    mediaId.set(m.id, existing.id)
    continue
  }
  try {
    const { data, mimetype } = await legacyFile(m.url)
    const name = decodeURIComponent(new URL(m.url).pathname.split('/').pop() || m.id)
    const file = { data, mimetype: m.mimeType || mimetype, name, size: data.length }
    const fields = { alt: m.altText ?? '', caption: m.caption, title: m.title, legacyId: m.id }
    const saved = existing
      ? await payload.update({ collection: 'media', id: existing.id, data: fields, file, overwriteExistingFiles: true, context: context() })
      : await payload.create({ collection: 'media', data: fields, file, context: context() })
    mediaId.set(m.id, saved.id)
  } catch (err) {
    if (/HTTP 404/.test((err as Error).message)) missingFiles.push(m.id)
    warn(`media ${m.id} (${m.url}): ${(err as Error).message}`)
  }
}
// The parity check expects these to arrive as null: the legacy API points at
// files its own server no longer has, and there is nothing to copy.
await fs.writeFile(path.join(CACHE_DIR, 'missing-files.list'), missingFiles.join('\n'))
log(`${mediaId.size} of ${mediaRefs.size} files in place`)
// IMPORT_MEDIA_ONLY=1: stop here. Repairs files without re-saving every
// document, which takes most of an hour against a remote database.
if (process.env.IMPORT_MEDIA_ONLY === '1') process.exit(0)
const media =(m: any) => (isMedia(m) ? (mediaId.get(m.id) ?? null) : null)

// ── 3. Content, pass 1: every document, without relations to other documents ─
const contentId = new Map<string, number>() // slug → payload id
const byLegacyId = new Map<number, number>() // legacy content id → payload id

const scalars = (d: Doc) => ({
  legacyId: d.id,
  slug: d.slug,
  title: d.title ?? d.slug,
  contentType: d.contentType.key,
  template: d.template && TEMPLATES.some((t) => t.id === d.template.id) ? String(d.template.id) : null,
  heroText: d.heroText,
  thumbnail: media(d.thumbnail),
  hero: (d.hero ?? []).map(media).filter(Boolean),
  publishedAt: d.publishedAt,
  orderIndex: orderIndex.get(d.slug) ?? 0,
  isFeatured: featured.has(d.slug),
  contacts: (d.contacts ?? []).map((c: Doc) => ({ label: c.label, type: c.type, value: c.value, personName: c.personName })),
  seo: d.seo
    ? { ...d.seo, ogImage: media(d.seo.ogImage), isIndexed: d.seo.isIndexed !== false, isFollowed: d.seo.isFollowed !== false }
    : undefined,
  _status: 'published' as const,
})

for (const d of docs.values()) {
  const existing = await payload.find({ collection: 'content', where: { slug: { equals: d.slug } }, limit: 1, depth: 0 })
  const data = scalars(d) as any
  const saved = existing.docs[0]
    ? await payload.update({ collection: 'content', id: existing.docs[0].id, data, context: context(), depth: 0 })
    : await payload.create({ collection: 'content', data, context: context(), depth: 0 })
  contentId.set(d.slug, saved.id)
  byLegacyId.set(d.id, saved.id)
}
log(`${contentId.size} documents saved (pass 1)`)

// ── 4. Content, pass 2: sections, blocks and detail ──────────────────────────
const ref = (card: any, where: string): number | null => {
  if (!isCard(card)) return null
  const id = contentId.get(card.slug)
  if (!id) warn(`${where}: reference to "${card.slug}" is not imported`)
  return id ?? null
}

const lexical = (html: string, where: string) => {
  const { state, dropped } = inlineHTMLToLexical(html)
  if (dropped.length) warn(`${where}: text keeps its words but drops <${dropped.join('>, <')}>, which the site does not render`)
  return state
}

function block(b: Doc, where: string): Doc | null {
  const base = { legacyId: b.id }
  const extra = (fields: string[]) =>
    fields.filter((f) => b[f] !== null && b[f] !== undefined).forEach((f) => warn(`${where}: ${b.blockType} block ${b.id} also carries "${f}", which is not kept`))
  switch (b.blockType) {
    case 'TEXT':
      extra(['media', 'referencedItem', 'url'])
      return b.text?.trim() ? { ...base, blockType: 'text', body: lexical(b.text, where) } : null
    case 'IMAGE':
      extra(['text', 'referencedItem', 'url'])
      return media(b.media) ? { ...base, blockType: 'image', media: media(b.media) } : null
    case 'VIDEO':
      extra(['text', 'referencedItem'])
      return { ...base, blockType: 'video', media: media(b.media), url: b.url ?? null }
    case 'CONTENT_REFERENCE': {
      extra(['text', 'media', 'url'])
      const item = ref(b.referencedItem, where)
      return item ? { ...base, blockType: 'reference', item } : null
    }
    case 'LINK':
      return {
        ...base,
        blockType: 'link',
        label: b.text ?? '',
        url: b.url ?? null,
        media: media(b.media),
        item: b.referencedItem ? ref(b.referencedItem, where) : null,
      }
    default:
      warn(`${where}: block type ${b.blockType} is not supported`)
      return null
  }
}

// Legacy order: by orderIndex, ties kept in the order the API sent them.
const ordered = <T extends { orderIndex: number }>(xs: T[] | null) =>
  (xs ?? []).map((x, i) => [x, i] as const).sort((a, b) => a[0].orderIndex - b[0].orderIndex || a[1] - b[1]).map(([x]) => x)

function detailData(d: Doc): Doc {
  const spec = DETAIL_SPEC[d.contentType.key as keyof typeof DETAIL_SPEC]
  if (!d.detail) return { hasDetail: false }
  if (!spec) return { hasDetail: true, detailExtra: d.detail }
  const typed = new Set(['contentItemId', ...spec.map((f) => f.name)])
  const group: Doc = {}
  for (const f of spec) {
    const v = d.detail[f.name]
    const where = `${d.slug} detail.${f.name}`
    if (f.kind === 'card') group[f.name] = ref(v, where)
    else if (f.kind === 'cards') group[f.name] = (v ?? []).map((c: any) => ref(c, where)).filter(Boolean)
    else if (f.kind === 'cardId') group[f.name] = typeof v === 'number' ? (byLegacyId.get(v) ?? null) : null
    else if (f.kind === 'schedules')
      group[f.name] = (v ?? []).map((s: Doc) => ({ campus: ref(s.campus, where), venue: s.venue, startDate: s.startDate, endDate: s.endDate }))
    else group[f.name] = v ?? null
  }
  const leftovers = Object.fromEntries(Object.entries(d.detail).filter(([k]) => !typed.has(k)))
  return {
    hasDetail: true,
    [detailGroupName(d.contentType.key)]: group,
    detailExtra: Object.keys(leftovers).length ? leftovers : null,
  }
}

// A DYNAMIC section's query is not in the legacy response, only its result.
// Two parts of it are inferred from that result: "featured only" when every
// item is featured and the type has more items than that (news-events'
// "Featured"), and the limit when it shows fewer than the type has. When it
// shows all of them, the limit is unknown, and 12 is no fewer than today's.
const typeTotal = new Map<string, number>()
for (const slug of orderIndex.keys()) {
  const key = docs.get(slug)?.contentType.key
  if (key) typeTotal.set(key, (typeTotal.get(key) ?? 0) + 1)
}
function dynamicRule(s: Doc) {
  if (s.structuredMode !== 'DYNAMIC') return { dynamicFeaturedOnly: false, dynamicLimit: 12 }
  const items: Card[] = s.items ?? []
  const key = s.structuredContentType?.key
  const featuredOfType = [...featured].filter((slug) => docs.get(slug)?.contentType.key === key).length
  const featuredOnly = items.length > 0 && items.every((c) => featured.has(c.slug)) && (typeTotal.get(key) ?? 0) > items.length
  const pool = featuredOnly ? featuredOfType : (typeTotal.get(key) ?? 0)
  return { dynamicFeaturedOnly: featuredOnly, dynamicLimit: items.length && items.length < pool ? items.length : 12 }
}

for (const d of docs.values()) {
  const sections = ordered(d.sections).map((s: Doc) => {
    const where = `${d.slug} section ${s.id}`
    if (s.type === 'STRUCTURED') {
      return {
        legacyId: s.id,
        title: s.title,
        type: 'STRUCTURED',
        structuredContentType: s.structuredContentType?.key ?? null,
        structuredMode: s.structuredMode ?? 'CURATED',
        // A DYNAMIC section is a query, but its current items are kept too, so
        // switching it to CURATED in the admin starts from what is live.
        items: (s.items ?? []).map((c: any) => ref(c, where)).filter(Boolean),
        ...dynamicRule(s),
      }
    }
    return {
      legacyId: s.id,
      title: s.title,
      type: 'SPECIFIC',
      blocks: ordered(s.blocks).map((b: Doc) => block(b, where)).filter(Boolean),
    }
  })
  await payload.update({
    collection: 'content',
    id: contentId.get(d.slug)!,
    data: { sections, ...detailData(d), _status: 'published' } as any,
    context: context(),
    depth: 0,
  })
}
log(`${docs.size} documents completed (pass 2)`)

// ── 5. Site-wide records ─────────────────────────────────────────────────────
// Level 2 is `children`, level 3 `grandchildren` (src/globals/Navigation.ts).
const navRows = (items: Doc[] | undefined, depth = 1): Doc[] =>
  (items ?? []).map((n) => ({
    legacyId: n.id,
    label: n.label,
    slug: n.slug,
    ...(depth < 3 ? { [depth === 1 ? 'children' : 'grandchildren']: navRows(n.children, depth + 1) } : {}),
  }))
const flat = (items: Doc[] | undefined) => (items ?? []).map((n) => ({ legacyId: n.id, label: n.label, slug: n.slug }))
if (navigation) {
  await payload.updateGlobal({
    slug: 'navigation',
    data: { header: navRows(navigation.header), footer: flat(navigation.footer) } as any,
    context: context(),
  })
}

async function upsert(collection: any, match: Doc, data: Doc) {
  const existing = await payload.find({ collection, where: match, limit: 1, depth: 0 })
  return existing.docs[0]
    ? payload.update({ collection, id: existing.docs[0].id, data, context: context() })
    : payload.create({ collection, data, context: context() })
}

for (const c of (await legacyGet<Doc[]>('/public/contact-details')) ?? []) {
  await upsert('contact-details', { legacyId: { equals: c.id } }, { legacyId: c.id, label: c.label, type: c.type, value: c.value, orderIndex: c.orderIndex })
}
const siteConfig = await legacyGet<Doc>('/public/site-config')
for (const s of siteConfig?.settings ?? []) {
  await upsert('site-settings', { key: { equals: s.key } }, {
    key: s.key,
    group: s.group,
    valueType: s.valueType,
    // A json field parses a string it is given, so a STRING setting
    // ("| National Institute of Design") goes in JSON-encoded, or it is refused.
    value: JSON.stringify(s.value),
  })
}
for (const t of (await legacyGet<Doc[]>('/public/themes')) ?? []) {
  const { id, ...rest } = t
  await upsert('themes', { legacyId: { equals: id } }, { ...rest, legacyId: id })
}
for (const c of collaborators) {
  await upsert('collaborators', { legacyId: { equals: c.id } }, { legacyId: c.id, slug: c.slug, name: c.name, logo: media(c.logo), websiteUrl: c.websiteUrl })
}

// Terms are not in a document's response; which records carry a term is
// read back from the lists, one per term and type.
const termItems = new Map<number, Set<number>>() // content id → term ids
for (const tax of (await legacyGet<Doc[]>('/public/taxonomies')) ?? []) {
  const saved = await upsert('taxonomies', { key: { equals: tax.key } }, { key: tax.key, name: tax.name })
  for (const term of tax.terms) {
    const t = await upsert('terms', { slug: { equals: term.slug } }, { slug: term.slug, name: term.name, taxonomy: saved.id })
    for (const { key } of CONTENT_TYPES) {
      const res = await legacyGet<{ items: Card[] }>(`/public/content-items?contentType=${key}&taxonomyTermSlug=${term.slug}&limit=50`)
      for (const c of res?.items ?? []) {
        const id = contentId.get(c.slug)
        if (id) termItems.set(id, (termItems.get(id) ?? new Set()).add(t.id))
      }
    }
  }
}
for (const [id, terms] of termItems) {
  await payload.update({ collection: 'content', id, data: { taxonomyTerms: [...terms], _status: 'published' } as any, context: context(), depth: 0 })
}

log(`done: ${docs.size} documents, ${mediaId.size} files, ${termItems.size} tagged records, ${warnings.length} warnings`)
if (warnings.length) log('warnings:\n  ' + warnings.join('\n  '))
process.exit(0)
