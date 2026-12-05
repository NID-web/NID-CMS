'use client'

import { requirePermission } from '@/components/session'
import { Notice, PageHeader } from '@/components/ui'

// Placeholder: built in BUILD-PROMPTS.md's next prompts.
export const UsersScreen = requirePermission('users.manage', function UsersScreen() {
  return (
    <>
      <PageHeader title="Users" />
      <Notice>Adding users, roles and invite links arrives in the next step.</Notice>
    </>
  )
})
