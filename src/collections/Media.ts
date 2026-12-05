import type { CollectionConfig, TextFieldSingleValidation } from 'payload'
import { publishers, signedIn } from '@/access'
import { isLegacyImport } from '@/content/validation'

// NID-CONTEXT §8.1: alt is required AT UPLOAD, not at use, or it never gets
// written. The importer is the one exception: legacy files arrive with
// altText null, and x-website already falls back to a card's title for those.
const requiredAlt: TextFieldSingleValidation = (value, { req }) =>
  isLegacyImport(req) || (typeof value === 'string' && value.trim() !== '')
    ? true
    : 'Describe the image for someone who cannot see it. Required for every upload.'

export const Media: CollectionConfig = {
  slug: 'media',
  admin: { group: 'Content', defaultColumns: ['filename', 'alt', 'updatedAt'] },
  access: {
    // Files are public: every one is served on the website.
    read: () => true,
    create: signedIn,
    update: signedIn,
    delete: publishers,
  },
  upload: {
    // Width, height and the focal point (§8.6: heroes crop differently at each
    // breakpoint) are captured here and sent as widthPx/heightPx/focalPoint.
    focalPoint: true,
    imageSizes: [
      { name: 'thumb', width: 480 },
      { name: 'medium', width: 1024 },
      { name: 'large', width: 2048 },
    ],
    mimeTypes: ['image/*', 'video/*', 'application/pdf'],
  },
  fields: [
    { name: 'alt', type: 'text', validate: requiredAlt, admin: { description: 'What the image shows. Required.' } },
    { name: 'caption', type: 'text', admin: { description: 'Section images only; heroes take no caption.' } },
    { name: 'credit', type: 'text' },
    {
      name: 'title',
      type: 'text',
      admin: { description: 'Shown as the file name in lists. Never used as alt text.' },
    },
    {
      name: 'legacyId',
      type: 'text',
      unique: true,
      index: true,
      admin: { readOnly: true, position: 'sidebar', description: 'The id in the old CMS. Kept: x-website refuses some images by it.' },
    },
  ],
}
