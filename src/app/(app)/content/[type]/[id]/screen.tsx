'use client'

import ArrowBackOutlined from '@mui/icons-material/ArrowBackOutlined'
import Button from '@mui/material/Button'
import NextLink from 'next/link'
import { contentTypeHref } from '@/components/shell/nav'
import { ErrorNotice, Loading, NoPermission, Notice, PageHeader } from '@/components/ui'
import { ApiError, ForbiddenError } from '@/lib/api/client'
import { useContentForm, useContentItem, useContentTypes } from '../../queries'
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
  const error = item.error ?? form.error
  if (error && (!item.data || !form.data)) {
    return (
      <>
        <PageHeader title={`${typeName} #${id}`} actions={back} />
        <ErrorNotice
          error={error}
          onRetry={() => {
            void item.refetch()
            void form.refetch()
          }}
        />
      </>
    )
  }
  if (!item.data || !form.data) return <Loading />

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
      // A save or a reload gives a new updatedAt: the form starts from it.
      key={item.data.updatedAt}
      item={item.data}
      form={form.data}
      typeName={typeName}
      onReload={() => void item.refetch()}
    />
  )
}
