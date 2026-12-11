'use client'

import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import MuiLink from '@mui/material/Link'
import Stack from '@mui/material/Stack'
import Tooltip from '@mui/material/Tooltip'
import Typography from '@mui/material/Typography'
import { useQueryClient } from '@tanstack/react-query'
import NextLink from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { contentTypeHref } from '@/components/shell/nav'
import { ConfirmDialog, ErrorNotice } from '@/components/ui'
import { ApiError, bodyMessage, cms } from '@/lib/api/client'
import { APPROVALS_KEY, CONTENT_ITEMS_KEY, CONTENT_TYPES_KEY } from '@/lib/api/query-keys'
import { SENT_FOR_APPROVAL, type ContentChange } from '@/lib/approvals'
import {
  conflictMessage,
  statusActions,
  usageSummary,
  type ContentUsage,
} from '@/lib/content-actions'
import type { Item } from '@/lib/content-form'
import { describeError } from '@/lib/errors'
import { notify } from '@/lib/notify'
import { useAfterChange } from '../../../approvals/queries'
import { featuredRefusal, useContentUsage } from '../../queries'

type Action = 'publish' | 'unpublish' | 'delete'

const CHANGE_ACTION = {
  publish: 'PUBLISH',
  unpublish: 'UNPUBLISH',
  delete: 'DELETE',
} as const satisfies Record<Action, ContentChange['action']>

/** What became of an action that didn't go through, for the editor to show. */
export type ActionRefusal =
  { kind: 'incomplete'; body: unknown } | { kind: 'message'; message: string }

/**
 * Publish, Unpublish and Delete on the edit screen (cms-guide.md §8.3–8.4).
 * Each asks first. They act on the page as saved, so they wait while the
 * editor holds unsaved changes (`blockedBy`).
 */
export function StatusActions({
  item,
  typeName,
  blockedBy,
  onRefused,
}: {
  item: Item
  typeName: string
  /** Why the buttons wait, or null when they can be used. */
  blockedBy: string | null
  onRefused: (refusal: ActionRefusal | null) => void
}) {
  const router = useRouter()
  const queryClient = useQueryClient()
  const afterChange = useAfterChange()
  const [asking, setAsking] = useState<Action | null>(null)
  const [busy, setBusy] = useState(false)
  const actions = statusActions(item)
  const itemKey = [...CONTENT_ITEMS_KEY, 'item', item.id]

  function refreshLists() {
    void queryClient.invalidateQueries({ queryKey: [...CONTENT_ITEMS_KEY, 'list'] })
    void queryClient.invalidateQueries({ queryKey: CONTENT_TYPES_KEY, exact: true })
  }

  async function run(action: Action) {
    onRefused(null)
    setBusy(true)
    const path = { params: { path: { id: item.id } } }
    try {
      // CLAUDE.md: at most 3 featured news items; publishing a featured page
      // puts it among them (lib/featured.ts).
      if (action === 'publish' && item.isFeatured) {
        const refusal = await featuredRefusal(item, typeName).catch(() => null)
        if (refusal) {
          setAsking(null)
          onRefused({ kind: 'message', message: refusal })
          return
        }
      }
      const { data, error, response } =
        action === 'publish'
          ? await cms.POST('/cms/content-items/{id}/publish', path)
          : action === 'unpublish'
            ? await cms.POST('/cms/content-items/{id}/unpublish', path)
            : await cms.DELETE('/cms/content-items/{id}', path)

      if (response.status === 202) {
        // §9.2: approval is on and this user can't publish directly. The
        // page reloads with its pendingChange banner; the badges move too.
        const change = data as ContentChange | undefined
        notify(SENT_FOR_APPROVAL[change?.action ?? CHANGE_ACTION[action]], 'success')
        await afterChange(item.id)
        setAsking(null)
        return
      }
      if (response.ok) {
        setAsking(null)
        refreshLists()
        // A delete may have cancelled a waiting change (§9.2).
        if (actions.cancelsPending) void queryClient.invalidateQueries({ queryKey: APPROVALS_KEY })
        if (action === 'delete') {
          queryClient.removeQueries({ queryKey: itemKey })
          notify(
            `“${item.title}” was deleted. You can restore it from the Deleted tab of ${typeName}.`,
            'success',
          )
          router.push(`${contentTypeHref(item.contentType.key)}?deleted=true`)
          return
        }
        // The page as it now is: a new updatedAt, so the editor starts from it.
        if (data) queryClient.setQueryData(itemKey, data)
        notify(
          action === 'publish'
            ? 'Published. The page is on the website.'
            : 'Unpublished. The page is off the website.',
          'success',
        )
        return
      }
      setAsking(null)
      if (response.status === 400 && action === 'publish') {
        onRefused({ kind: 'incomplete', body: error })
        return
      }
      if (response.status === 409) {
        onRefused({ kind: 'message', message: conflictMessage(error) })
        return
      }
      throw new ApiError(response.status, bodyMessage(error) ?? response.statusText, error)
    } catch (e) {
      setAsking(null)
      const message = describeError(e)
      if (message) onRefused({ kind: 'message', message })
    } finally {
      setBusy(false)
    }
  }

  if (!actions.publish && !actions.unpublish && !actions.delete) return null

  const button = (action: Action, label: string, color?: 'error') => (
    <Tooltip title={blockedBy ?? ''}>
      {/* A disabled button gets no hover: the span carries the tooltip. */}
      <span>
        <Button
          variant="outlined"
          color={color}
          onClick={() => setAsking(action)}
          disabled={!!blockedBy || busy}
        >
          {label}
        </Button>
      </span>
    </Tooltip>
  )

  return (
    <>
      {actions.delete && button('delete', 'Delete', 'error')}
      {actions.unpublish && button('unpublish', 'Unpublish')}
      {actions.publish && button('publish', actions.publish)}

      <ConfirmDialog
        open={asking === 'publish'}
        title={
          actions.publish === 'Send for approval' ? 'Send for approval?' : 'Publish this page?'
        }
        confirmLabel={actions.publish ?? 'Publish'}
        busy={busy}
        onConfirm={() => void run('publish')}
        onClose={() => setAsking(null)}
      >
        {actions.publish === 'Send for approval'
          ? `“${item.title}” goes on the website once an approver approves it.`
          : `“${item.title}” goes on the website now.`}
        {!item.publishedAt && ' Its published date is set to now.'}
      </ConfirmDialog>

      <ConfirmDialog
        open={asking === 'unpublish'}
        title={actions.viaApproval ? 'Send unpublishing for approval?' : 'Unpublish this page?'}
        confirmLabel={actions.viaApproval ? 'Send for approval' : 'Unpublish'}
        busy={busy}
        onConfirm={() => void run('unpublish')}
        onClose={() => setAsking(null)}
      >
        {actions.viaApproval
          ? `“${item.title}” comes off the website once an approver approves it, and stays in the CMS. Until then it stays on the website.`
          : `“${item.title}” comes off the website but stays in the CMS. It can be published again later.`}
      </ConfirmDialog>

      <DeleteDialog
        open={asking === 'delete'}
        item={item}
        typeName={typeName}
        viaApproval={actions.viaApproval}
        cancelsPending={actions.cancelsPending}
        busy={busy}
        onConfirm={() => void run('delete')}
        onClose={() => setAsking(null)}
      />
    </>
  )
}

/**
 * §8.4: where the page is used comes first (GET /usage), then the delete,
 * which hides the page and can be undone from the Deleted tab.
 */
function DeleteDialog({
  open,
  item,
  typeName,
  viaApproval,
  cancelsPending,
  busy,
  onConfirm,
  onClose,
}: {
  open: boolean
  item: Item
  typeName: string
  viaApproval: boolean
  cancelsPending: boolean
  busy: boolean
  onConfirm: () => void
  onClose: () => void
}) {
  const usage = useContentUsage(item.id, open)
  return (
    <ConfirmDialog
      open={open}
      title={viaApproval ? 'Send deleting for approval?' : 'Delete this page?'}
      confirmLabel={viaApproval ? 'Send for approval' : 'Delete'}
      destructive
      busy={busy || usage.isPending}
      onConfirm={onConfirm}
      onClose={onClose}
    >
      <Stack spacing={2}>
        <Typography>
          {viaApproval
            ? `Once an approver approves it, “${item.title}” is hidden from the website and from the CMS lists; until then it stays on the website.`
            : `“${item.title}” is hidden from the website and from the CMS lists.`}{' '}
          You can restore it from the Deleted tab of {typeName}.
        </Typography>
        {cancelsPending && (
          <Typography>
            The change waiting for approval on this page is cancelled; its sender sees it as
            cancelled.
          </Typography>
        )}
        {usage.isPending ? (
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            <CircularProgress size={16} />
            <Typography variant="body2">Checking where it’s used…</Typography>
          </Stack>
        ) : usage.error ? (
          <ErrorNotice error={usage.error} onRetry={() => void usage.refetch()} />
        ) : (
          usage.data && <UsageList usage={usage.data} />
        )}
      </Stack>
    </ConfirmDialog>
  )
}

function UsageList({ usage }: { usage: ContentUsage }) {
  const summary = usageSummary(usage)
  if (!summary) {
    return <Typography variant="body2">It isn’t used in any menu or on any other page.</Typography>
  }
  return (
    <Box>
      <Typography variant="body2" sx={{ mb: 1 }}>
        It’s used in {summary}. The website leaves it out of them once it’s deleted.
      </Typography>
      <Box component="ul" sx={{ m: 0, pl: 2.5, maxHeight: 240, overflowY: 'auto' }}>
        {usage.menus.map((menu) => (
          <Typography component="li" variant="body2" key={`menu-${menu.menuKey}`}>
            {menu.menuName} menu{menu.asParent && ' (as a heading with entries under it)'}
          </Typography>
        ))}
        {usage.pages.map((use, i) => (
          <Typography component="li" variant="body2" key={`page-${use.item.id}-${i}`}>
            <MuiLink
              component={NextLink}
              href={`${contentTypeHref(use.item.contentTypeKey)}/${use.item.id}`}
              target="_blank"
            >
              {use.item.title}
            </MuiLink>
            : {use.where}
          </Typography>
        ))}
      </Box>
    </Box>
  )
}
