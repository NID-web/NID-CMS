import type { CollectionConfig } from 'payload'
import { adminField, admins, ROLES, signedIn } from '@/access'

export const Users: CollectionConfig = {
  slug: 'users',
  admin: { useAsTitle: 'email', defaultColumns: ['email', 'name', 'role'], group: 'Admin' },
  auth: true,
  access: {
    read: signedIn,
    create: admins,
    update: ({ req, id }) => req.user?.id === id || admins({ req }),
    delete: admins,
    // The first user is created from the sign-in screen with no one signed in.
    admin: ({ req }) => Boolean(req.user),
  },
  fields: [
    { name: 'name', type: 'text' },
    {
      name: 'role',
      type: 'select',
      required: true,
      defaultValue: 'editor',
      options: ROLES.map((r) => ({ label: r[0].toUpperCase() + r.slice(1), value: r })),
      access: { update: adminField },
      saveToJWT: true,
    },
  ],
  hooks: {
    beforeChange: [
      // The very first account is the admin, or no one could ever grant a role.
      async ({ req, operation, data }) => {
        if (operation !== 'create') return data
        const { totalDocs } = await req.payload.count({ collection: 'users', req })
        return totalDocs === 0 ? { ...data, role: 'admin' } : data
      },
    ],
  },
}
