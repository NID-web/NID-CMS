'use client'

import ArrowBackOutlined from '@mui/icons-material/ArrowBackOutlined'
import Button from '@mui/material/Button'
import NextLink from 'next/link'
import { contentTypeHref } from '@/components/shell/nav'
import { Notice, PageHeader } from '@/components/ui'
import { useContentTypes } from '../../queries'

// A placeholder: the edit screen is built on GET /cms/content-items/{id} and
// /form (cms-guide.md §6–7; docs/PHASE2-NOTES.md) in a later step.
export function ContentItemScreen({ type, id }: { type: string; id: string }) {
  const types = useContentTypes()
  const name = types.data?.find((t) => t.key === type)?.displayName ?? 'Content'
  return (
    <>
      <PageHeader
        title={`${name} #${id}`}
        actions={
          <Button
            component={NextLink}
            href={contentTypeHref(type)}
            startIcon={<ArrowBackOutlined />}
          >
            Back to the list
          </Button>
        }
      />
      <Notice>The edit screen isn’t built yet.</Notice>
    </>
  )
}
