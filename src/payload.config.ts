import { postgresAdapter } from '@payloadcms/db-postgres'
import {
  BoldFeature,
  FixedToolbarFeature,
  InlineToolbarFeature,
  ItalicFeature,
  lexicalEditor,
  ParagraphFeature,
} from '@payloadcms/richtext-lexical'
import { vercelBlobStorage } from '@payloadcms/storage-vercel-blob'
import path from 'path'
import { buildConfig } from 'payload'
import sharp from 'sharp'
import { fileURLToPath } from 'url'

import { Content } from './collections/Content'
import { Media } from './collections/Media'
import { Collaborators, ContactDetails, SiteSettings, Taxonomies, Terms, Themes } from './collections/small'
import { Users } from './collections/Users'
import { Navigation } from './globals/Navigation'
import { migrations } from './migrations'

const filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(filename)

const secret = process.env.PAYLOAD_SECRET
if (!secret && process.env.NODE_ENV === 'production') throw new Error('PAYLOAD_SECRET is not set')

export default buildConfig({
  serverURL: process.env.PUBLIC_SERVER_URL || '',
  admin: {
    user: Users.slug,
    importMap: { baseDir: path.resolve(dirname) },
    meta: { titleSuffix: ' · NID CMS' },
  },
  collections: [Content, Media, Taxonomies, Terms, Collaborators, ContactDetails, SiteSettings, Themes, Users],
  globals: [Navigation],
  // Only what x-website renders from a TEXT block: paragraphs, bold, italic.
  // Its richText (format.ts) strips every other tag, so a link, list or
  // heading written here would vanish from the site without a word. Links are
  // LINK blocks; a list is a run of TEXT blocks starting "- " (src/content/richtext.ts).
  editor: lexicalEditor({
    features: [ParagraphFeature(), BoldFeature(), ItalicFeature(), FixedToolbarFeature(), InlineToolbarFeature()],
  }),
  secret: secret || 'dev-only-secret-not-for-deploys',
  typescript: { outputFile: path.resolve(dirname, 'payload-types.ts') },
  // Development pushes schema changes straight to the database. Production
  // never does: it runs these migrations when the server starts, so a deploy
  // brings its own schema. After changing a collection, run
  // `npm run payload migrate:create <name>` and commit the result.
  db: postgresAdapter({ pool: { connectionString: process.env.DATABASE_URL || '' }, prodMigrations: migrations }),
  sharp,
  plugins: [
    // Vercel's disk is read-only, so deployed uploads go to Vercel Blob. Files
    // are public (every one is on the website), so they are served straight
    // from the Blob URL rather than through Payload's access check.
    vercelBlobStorage({
      enabled: Boolean(process.env.BLOB_READ_WRITE_TOKEN),
      collections: { media: { disablePayloadAccessControl: true } },
      token: process.env.BLOB_READ_WRITE_TOKEN || '',
    }),
  ],
})
