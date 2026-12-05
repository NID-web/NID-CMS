'use client'

import { requirePermission } from '@/components/session'
import { Notice, PageHeader } from '@/components/ui'

// Placeholder: built in BUILD-PROMPTS.md's next prompts.
export const RolesScreen = requirePermission('roles.manage', function RolesScreen() {
  return (
    <>
      <PageHeader title="Roles" />
      <Notice>Creating and editing roles arrives in a later step.</Notice>
    </>
  )
})
