import type { Block, CollectionBeforeChangeHook, CollectionConfig } from 'payload'
import { ValidationError } from 'payload'
import { atLeast, publishers, signedIn } from '@/access'
import { detailFields } from '@/content/detail'
import { CONTENT_TYPES, TEMPLATES } from '@/content/types'
import { ARROW_CHARS, arrowMessage, isLegacyImport, MAX_FEATURED_NEWS } from '@/content/validation'
import { rebuildSiteAfterChange, rebuildSiteAfterDelete } from '@/hooks/rebuildSite'

// One collection for every document and record, as in the legacy CMS: a page,
// a person, a discipline and a news item are all `content`, told apart by
// `contentType`. The shape mirrors the wire format (src/wire/dto.ts) so that
// /public/content/{slug} is a straight serialisation, and x-website's page
// adapter keeps doing the mapping to content-model.ts.

/** The id the old CMS gave a row. Kept so references, x-website's floors and
 *  its per-id rules keep working; new rows get one from src/wire/ids.ts. */
const legacyId = { name: 'legacyId', type: 'number', admin: { hidden: true } } as const

const TextBlock: Block = {
  slug: 'text',
  labels: { singular: 'Text', plural: 'Text' },
  fields: [legacyId, { name: 'body', type: 'richText', required: true }],
}

const ImageBlock: Block = {
  slug: 'image',
  fields: [legacyId, { name: 'media', type: 'upload', relationTo: 'media', required: true }],
}

const VideoBlock: Block = {
  slug: 'video',
  fields: [
    legacyId,
    { name: 'media', type: 'upload', relationTo: 'media' },
    { name: 'url', type: 'text', admin: { description: 'A hosted film (YouTube, Vimeo) instead of an uploaded file.' } },
  ],
}

const ReferenceBlock: Block = {
  slug: 'reference',
  labels: { singular: 'Reference', plural: 'References' },
  fields: [legacyId, { name: 'item', type: 'relationship', relationTo: 'content', required: true }],
}

const LinkBlock: Block = {
  slug: 'link',
  admin: { disableBlockName: true },
  fields: [
    legacyId,
    { name: 'label', type: 'text', required: true, admin: { description: 'Names the destination. No arrows.' } },
    { name: 'url', type: 'text', admin: { description: 'An external address, or leave empty and attach a file.' } },
    { name: 'media', type: 'upload', relationTo: 'media', admin: { description: 'A document (PDF) to link to.' } },
    { name: 'item', type: 'relationship', relationTo: 'content', admin: { description: 'Or a page or record on this site.' } },
  ],
}

const enforceRules: CollectionBeforeChangeHook = async ({ data, req, originalDoc }) => {
  if (data._status === 'published' && !atLeast(req, 'publisher') && !isLegacyImport(req)) {
    throw new ValidationError({
      errors: [{ path: '_status', message: 'Only a publisher can publish. Save a draft and ask a publisher.' }],
    })
  }
  if (isLegacyImport(req) || data._status !== 'published') return data

  const errors: { path: string; message: string }[] = []
  const sections = (data.sections ?? []) as Array<{ title?: string | null; blocks?: Array<Record<string, unknown>> }>

  // §8.5: a page with no sections reads as neglect. Records (people, news…)
  // carry their content in `detail` and may have none.
  if (data.contentType === 'static' && sections.length === 0) {
    errors.push({ path: 'sections', message: 'A page needs at least one section before it can be published.' })
  }
  sections.forEach((s, i) => {
    if (!s.title?.trim()) errors.push({ path: `sections.${i}.title`, message: 'Every section needs a title.' })
    s.blocks?.forEach((b, j) => {
      const label = b.blockType === 'link' ? String(b.label ?? '') : ''
      if (ARROW_CHARS.test(label)) errors.push({ path: `sections.${i}.blocks.${j}.label`, message: arrowMessage(label) })
      if (b.blockType === 'link' && !b.url && !b.media && !b.item) {
        errors.push({ path: `sections.${i}.blocks.${j}.url`, message: 'A link needs an address, a file or a page.' })
      }
    })
  })

  if (data.contentType === 'news' && data.isFeatured) {
    const { totalDocs } = await req.payload.count({
      collection: 'content',
      req,
      where: {
        contentType: { equals: 'news' },
        isFeatured: { equals: true },
        _status: { equals: 'published' },
        ...(originalDoc?.id ? { id: { not_equals: originalDoc.id } } : {}),
      },
    })
    if (totalDocs >= MAX_FEATURED_NEWS) {
      errors.push({
        path: 'isFeatured',
        message: `${MAX_FEATURED_NEWS} news items are already featured. Unfeature one first.`,
      })
    }
  }

  if (errors.length) throw new ValidationError({ collection: 'content', errors })
  if (!data.publishedAt) data.publishedAt = new Date().toISOString()
  return data
}

export const Content: CollectionConfig = {
  slug: 'content',
  labels: { singular: 'Content', plural: 'Content' },
  admin: {
    useAsTitle: 'title',
    defaultColumns: ['title', 'contentType', 'slug', '_status', 'updatedAt'],
    listSearchableFields: ['title', 'slug'],
    group: 'Content',
  },
  versions: { drafts: true, maxPerDoc: 50 },
  access: { read: signedIn, create: signedIn, update: signedIn, delete: publishers },
  // What a relation to content loads by default: a card, not the whole record.
  defaultPopulate: {
    legacyId: true,
    slug: true,
    title: true,
    heroText: true,
    thumbnail: true,
    contentType: true,
    publishedAt: true,
    detail_event: true,
  },
  hooks: {
    beforeChange: [enforceRules],
    afterChange: [rebuildSiteAfterChange],
    afterDelete: [rebuildSiteAfterDelete],
  },
  fields: [
    {
      type: 'row',
      fields: [
        {
          name: 'contentType',
          type: 'select',
          required: true,
          index: true,
          defaultValue: 'static',
          options: CONTENT_TYPES.map((c) => ({ label: c.displayName, value: c.key })),
        },
        {
          name: 'template',
          type: 'select',
          options: TEMPLATES.map((t) => ({ label: t.name, value: String(t.id) })),
        },
      ],
    },
    { name: 'title', type: 'text', required: true },
    {
      name: 'slug',
      type: 'text',
      required: true,
      unique: true,
      index: true,
      admin: { description: 'Unique across the whole site (convocation-2026). The website maps it to a path.' },
    },
    { name: 'heroText', type: 'textarea', admin: { description: 'The summary line.' } },
    { name: 'thumbnail', type: 'upload', relationTo: 'media' },
    { name: 'hero', type: 'upload', relationTo: 'media', hasMany: true },
    {
      type: 'row',
      fields: [
        { name: 'publishedAt', type: 'date', admin: { date: { pickerAppearance: 'dayAndTime' } } },
        { name: 'orderIndex', type: 'number', defaultValue: 0 },
        { name: 'isFeatured', type: 'checkbox', defaultValue: false },
      ],
    },
    { name: 'taxonomyTerms', type: 'relationship', relationTo: 'terms', hasMany: true },
    {
      name: 'sections',
      type: 'array',
      admin: { initCollapsed: true },
      fields: [
        legacyId,
        { name: 'title', type: 'text' },
        {
          name: 'type',
          type: 'select',
          required: true,
          defaultValue: 'SPECIFIC',
          options: [
            { label: 'Blocks (text, images, links)', value: 'SPECIFIC' },
            { label: 'A list of records', value: 'STRUCTURED' },
          ],
        },
        {
          name: 'blocks',
          type: 'blocks',
          blocks: [TextBlock, ImageBlock, VideoBlock, ReferenceBlock, LinkBlock],
          admin: { condition: (_, s) => s?.type === 'SPECIFIC' },
        },
        {
          name: 'structuredContentType',
          type: 'select',
          options: CONTENT_TYPES.map((c) => ({ label: c.displayName, value: c.key })),
          admin: { condition: (_, s) => s?.type === 'STRUCTURED' },
        },
        {
          name: 'structuredMode',
          type: 'select',
          defaultValue: 'CURATED',
          options: [
            { label: 'Hand-picked', value: 'CURATED' },
            { label: 'Latest of the type', value: 'DYNAMIC' },
          ],
          admin: { condition: (_, s) => s?.type === 'STRUCTURED' },
        },
        {
          name: 'items',
          type: 'relationship',
          relationTo: 'content',
          hasMany: true,
          admin: { condition: (_, s) => s?.type === 'STRUCTURED' && s?.structuredMode !== 'DYNAMIC' },
        },
        {
          name: 'dynamicFeaturedOnly',
          type: 'checkbox',
          label: 'Featured only',
          admin: { condition: (_, s) => s?.type === 'STRUCTURED' && s?.structuredMode === 'DYNAMIC' },
        },
        {
          name: 'dynamicLimit',
          type: 'number',
          defaultValue: 12,
          min: 1,
          max: 50,
          admin: { condition: (_, s) => s?.type === 'STRUCTURED' && s?.structuredMode === 'DYNAMIC' },
        },
      ],
    },
    {
      name: 'contacts',
      type: 'array',
      fields: [
        {
          type: 'row',
          fields: [
            { name: 'label', type: 'text', required: true },
            {
              name: 'type',
              type: 'select',
              required: true,
              defaultValue: 'EMAIL',
              options: ['EMAIL', 'PHONE'],
            },
            { name: 'value', type: 'text', required: true },
            { name: 'personName', type: 'text' },
          ],
        },
      ],
    },
    ...detailFields(),
    {
      name: 'hasDetail',
      type: 'checkbox',
      defaultValue: true,
      admin: { hidden: true },
      // false only on imported records the legacy CMS sent `detail: null` for.
    },
    {
      name: 'detailExtra',
      type: 'json',
      admin: {
        description: 'Detail fields the old CMS sent that this one has no field for yet. Sent as they are.',
        condition: (data) => Boolean(data?.detailExtra),
      },
    },
    {
      name: 'seo',
      type: 'group',
      label: 'SEO',
      fields: [
        { name: 'metaTitle', type: 'text' },
        { name: 'metaDescription', type: 'textarea' },
        { name: 'keywords', type: 'text' },
        { name: 'canonicalUrl', type: 'text' },
        { name: 'ogTitle', type: 'text' },
        { name: 'ogDescription', type: 'textarea' },
        { name: 'ogImage', type: 'upload', relationTo: 'media' },
        { name: 'isIndexed', type: 'checkbox', defaultValue: true },
        { name: 'isFollowed', type: 'checkbox', defaultValue: true },
      ],
    },
    { ...legacyId, unique: true, index: true, admin: { readOnly: true, position: 'sidebar' } },
  ],
}
