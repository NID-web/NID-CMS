import type { Field, GlobalConfig } from 'payload'
import { admins, signedIn } from '@/access'
import { rebuildSiteAfterGlobalChange } from '@/hooks/rebuildSite'

// The header menu and the footer, sent with every document as `navigation`
// and on their own at /public/navigation/{header|footer}. Items name a
// content slug, not a relation: x-website maps slugs to paths, and the legacy
// menu carries slugs with no document behind them.

const itemFields = (children?: Field): Field[] => [
  {
    type: 'row',
    fields: [
      { name: 'label', type: 'text', required: true },
      { name: 'slug', type: 'text', required: true },
    ],
  },
  { name: 'legacyId', type: 'number', admin: { hidden: true } },
  ...(children ? [children] : []),
]

// Three levels: the deepest the legacy header goes (About NID › Campuses › a
// campus). The two nested arrays need different names: two arrays both called
// `children` make Postgres relations of the same name, and every read of the
// global fails ("multiple relations with name children"). Both are sent as
// `children` (navItems in src/wire/serialise.ts).
const level = (depth: number): Field => ({
  name: depth > 1 ? 'children' : 'grandchildren',
  type: 'array',
  admin: { initCollapsed: true },
  fields: itemFields(depth > 1 ? level(depth - 1) : undefined),
})

export const Navigation: GlobalConfig = {
  slug: 'navigation',
  admin: { group: 'Site' },
  access: { read: signedIn, update: admins },
  hooks: { afterChange: [rebuildSiteAfterGlobalChange] },
  fields: [
    { name: 'header', type: 'array', fields: itemFields(level(2)) },
    {
      name: 'footer',
      type: 'array',
      admin: { description: 'One flat list; the website splits it into two columns.' },
      fields: itemFields(),
    },
  ],
}
