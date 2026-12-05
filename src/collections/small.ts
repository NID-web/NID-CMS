import type { CollectionConfig, Field } from 'payload'
import { admins, publishers, staffRead } from '@/access'
import { isLegacyImport } from '@/content/validation'
import { rebuildSiteAfterChange, rebuildSiteAfterDelete } from '@/hooks/rebuildSite'

// The site-wide collections behind /public/taxonomies, /collaborators,
// /contact-details, /site-config and /themes. Each keeps the legacy numeric id
// (legacyId) the wire format sends.

const legacyId: Field = {
  name: 'legacyId',
  type: 'number',
  unique: true,
  index: true,
  admin: { readOnly: true, position: 'sidebar' },
}

const rebuilds = { afterChange: [rebuildSiteAfterChange], afterDelete: [rebuildSiteAfterDelete] }

export const Taxonomies: CollectionConfig = {
  slug: 'taxonomies',
  admin: { useAsTitle: 'name', group: 'Site' },
  access: { read: staffRead, create: admins, update: admins, delete: admins },
  hooks: rebuilds,
  fields: [
    { name: 'key', type: 'text', required: true, unique: true },
    { name: 'name', type: 'text', required: true },
    { name: 'terms', type: 'join', collection: 'terms', on: 'taxonomy' },
  ],
}

export const Terms: CollectionConfig = {
  slug: 'terms',
  admin: { useAsTitle: 'name', group: 'Site' },
  access: { read: staffRead, create: publishers, update: publishers, delete: publishers },
  hooks: rebuilds,
  fields: [
    { name: 'taxonomy', type: 'relationship', relationTo: 'taxonomies', required: true },
    { name: 'slug', type: 'text', required: true, unique: true },
    { name: 'name', type: 'text', required: true },
  ],
}

export const Collaborators: CollectionConfig = {
  slug: 'collaborators',
  admin: { useAsTitle: 'name', group: 'Site' },
  access: { read: staffRead, create: publishers, update: publishers, delete: publishers },
  hooks: rebuilds,
  fields: [
    { name: 'name', type: 'text', required: true },
    { name: 'slug', type: 'text', required: true, unique: true },
    { name: 'logo', type: 'upload', relationTo: 'media' },
    { name: 'websiteUrl', type: 'text' },
    legacyId,
  ],
}

export const ContactDetails: CollectionConfig = {
  slug: 'contact-details',
  labels: { singular: 'Contact detail', plural: 'Contact details' },
  admin: { useAsTitle: 'label', defaultColumns: ['label', 'type', 'value', 'orderIndex'], group: 'Site' },
  access: { read: staffRead, create: publishers, update: publishers, delete: publishers },
  hooks: rebuilds,
  fields: [
    { name: 'label', type: 'text', required: true },
    { name: 'type', type: 'select', required: true, options: ['EMAIL', 'PHONE'], defaultValue: 'EMAIL' },
    { name: 'value', type: 'text', required: true },
    { name: 'orderIndex', type: 'number', required: true, defaultValue: 0 },
    legacyId,
  ],
}

export const SiteSettings: CollectionConfig = {
  slug: 'site-settings',
  labels: { singular: 'Site setting', plural: 'Site settings' },
  admin: { useAsTitle: 'key', defaultColumns: ['key', 'group', 'valueType'], group: 'Admin' },
  access: { read: staffRead, create: admins, update: admins, delete: admins },
  hooks: rebuilds,
  fields: [
    { name: 'key', type: 'text', required: true, unique: true },
    { name: 'group', type: 'text' },
    {
      name: 'valueType',
      type: 'select',
      required: true,
      options: ['STRING', 'NUMBER', 'BOOLEAN', 'JSON'],
      defaultValue: 'STRING',
    },
    { name: 'value', type: 'json', required: true, admin: { description: 'JSON: a string in quotes, a number, true/false, or an object.' } },
  ],
}

const colour = (name: string): Field => ({ name, type: 'text', required: true })

export const Themes: CollectionConfig = {
  slug: 'themes',
  admin: { useAsTitle: 'name', group: 'Site' },
  access: { read: staffRead, create: admins, update: admins, delete: admins },
  hooks: {
    ...rebuilds,
    // Activating a theme deactivates the others: /public/site-config sends one.
    // Imported as they are, because the legacy data has two active.
    afterChange: [
      async ({ doc, req }) => {
        if (doc.isActive && !isLegacyImport(req)) {
          await req.payload.update({
            collection: 'themes',
            where: { and: [{ isActive: { equals: true } }, { id: { not_equals: doc.id } }] },
            data: { isActive: false },
            req,
          })
        }
        return doc
      },
      rebuildSiteAfterChange,
    ],
  },
  fields: [
    { name: 'name', type: 'text', required: true },
    { name: 'isActive', type: 'checkbox', defaultValue: false },
    { name: 'description', type: 'textarea' },
    ...['colour1', 'colour2', 'colour3', 'colour4', 'colour5', 'motif1', 'motif2', 'motif3'].map(colour),
    legacyId,
  ],
}

