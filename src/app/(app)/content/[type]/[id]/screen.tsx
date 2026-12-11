'use client'

import ArrowBackOutlined from '@mui/icons-material/ArrowBackOutlined'
import Button from '@mui/material/Button'
import NextLink from 'next/link'
import { useMemo } from 'react'
import { contentTypeHref } from '@/components/shell/nav'
import { ErrorNotice, Loading, NoPermission, Notice, PageHeader } from '@/components/ui'
import { ApiError, ForbiddenError } from '@/lib/api/client'
import { hasProposedPage, proposedItem } from '@/lib/approvals'
import { useApprovalChange } from '../../../approvals/queries'
import { useDepartments } from '../../../departments/queries'
import { useContentForm, useContentItem, useContentTypes, useTagGroups } from '../../queries'
import { ItemEditor } from './editor'

/**
 * Loads the page (GET /cms/content-items/{id}) and its type's form (/form),
 * cms-guide.md §6–7, then hands both to the editor.
 */
export function ContentItemScreen({ type, id }: { type: string; id: string }) {
  const itemId = Number(id)
  const valid = Number.isInteger(itemId) && itemId > 0
  const types = useContentTypes()
  const item = useContentItem(valid ? itemId : 0)
  const form = useContentForm(type)
  const typeName = types.data?.find((t) => t.key === type)?.displayName ?? 'Content'

  // §9.3: the sender of a waiting edit sees and edits what they sent, from
  // GET /cms/approvals/{id}, not the live page. Asked again after each
  // update of the change (its updatedAt).
  const pending = item.data && hasProposedPage(item.data) ? item.data.pendingChange : null
  const change = useApprovalChange(pending?.id ?? null, pending?.updatedAt)
  const tagGroups = useTagGroups()
  const departments = useDepartments()
  // The editor keeps the first proposal it gets, so the names of tags and
  // departments the live page doesn't have are waited for (or given up on).
  const namesReady = !tagGroups.isPending && !departments.isPending
  const proposed = useMemo(() => {
    if (!pending || !item.data || !form.data || !change.data?.proposed || !namesReady) {
      return undefined
    }
    return proposedItem(item.data, change.data.proposed, {
      form: form.data,
      refs: change.data.refs,
      tagGroups: tagGroups.data,
      departments: departments.data,
      typeName: (key) => types.data?.find((t) => t.key === key)?.displayName,
    })
  }, [
    pending,
    item.data,
    form.data,
    change.data,
    namesReady,
    tagGroups.data,
    departments.data,
    types.data,
  ])

  const back = (
    <Button component={NextLink} href={contentTypeHref(type)} startIcon={<ArrowBackOutlined />}>
      Back to the list
    </Button>
  )

  // §6: 403 outside the user's departments, 404 if missing or deleted.
  if (item.error instanceof ForbiddenError) return <NoPermission />
  if (!valid || (item.error instanceof ApiError && item.error.status === 404)) {
    return (
      <>
        <PageHeader title={`${typeName} #${id}`} actions={back} />
        <Notice severity="warning">This page doesn’t exist, or it was deleted.</Notice>
      </>
    )
  }
  const error = item.error ?? form.error ?? (pending ? change.error : null)
  if (error && (!item.data || !form.data || (pending && !change.data))) {
    return (
      <>
        <PageHeader title={`${typeName} #${id}`} actions={back} />
        <ErrorNotice
          error={error}
          onRetry={() => {
            void item.refetch()
            void form.refetch()
            if (pending) void change.refetch()
          }}
        />
      </>
    )
  }
  const waiting = !!pending && (!change.data || (!!change.data.proposed && !proposed))
  if (!item.data || !form.data || waiting) return <Loading />

  if (item.data.contentType.key !== type) {
    return (
      <>
        <PageHeader title={item.data.title} actions={back} />
        <Notice severity="warning">This page isn’t a {typeName.toLowerCase()}.</Notice>
      </>
    )
  }

  return (
    <ItemEditor
      // A save or a reload gives a new updatedAt, and sending or updating a
      // change a new pendingChange: the form starts from it.
      key={`${item.data.updatedAt}|${pending?.id ?? ''}|${pending?.updatedAt ?? ''}`}
      item={item.data}
      proposed={proposed}
      form={form.data}
      typeName={typeName}
      onReload={() => void item.refetch()}
    />
  )
}
