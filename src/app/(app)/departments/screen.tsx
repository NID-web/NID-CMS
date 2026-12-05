'use client'

import { Can } from '@/components/session'
import { Notice, PageHeader } from '@/components/ui'

// Placeholder: built in a later prompt. Every logged-in user may list
// departments; editing needs departments.manage (cms-access-and-workflow.md §4).
export function DepartmentsScreen() {
  return (
    <>
      <PageHeader title="Departments" />
      <Notice>The departments list arrives in a later step.</Notice>
      <Can permission="departments.manage" fallback={<Notice>You can view departments.</Notice>}>
        <Notice>You can add and edit departments.</Notice>
      </Can>
    </>
  )
}
