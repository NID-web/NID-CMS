'use client'

import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Chip from '@mui/material/Chip'
import ListItem from '@mui/material/ListItem'
import ListItemButton from '@mui/material/ListItemButton'
import ListItemText from '@mui/material/ListItemText'
import Stack from '@mui/material/Stack'
import Tab from '@mui/material/Tab'
import Tabs from '@mui/material/Tabs'
import Typography from '@mui/material/Typography'
import { useQueryClient } from '@tanstack/react-query'
import NextLink from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useEffect } from 'react'
import { useMe } from '@/components/session'
import { contentTypeHref } from '@/components/shell/nav'
import { ErrorNotice, PageHeader, Pager, RowList } from '@/components/ui'
import { APPROVALS_KEY } from '@/lib/api/query-keys'
import {
  canApproveSomething,
  CHANGE_ACTION_LABEL,
  languagesLabel,
  type ContentChange,
} from '@/lib/approvals'
import { formatDateTime } from '@/lib/dates'
import { ChangeStatusChip } from './status-chip'
import { useApprovalCounts, useApprovalList, type ApprovalView } from './queries'
import { WithdrawButton } from './withdraw-button'

export const changeHref = (id: number) => `/approvals/${id}`

/**
 * cms-access-and-workflow.md §5.5: "Waiting for my approval" for approvers,
 * "My changes" for everyone (cms-guide.md §9.3). The tab and page are in the
 * URL, so Back and a shared link land on the same list.
 */
export function ApprovalsScreen() {
  const me = useMe()
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const queryClient = useQueryClient()
  const canApprove = canApproveSomething(me)
  const view: ApprovalView =
    canApprove && searchParams.get('tab') !== 'mine' ? 'to-approve' : 'mine'
  const page = Math.max(1, Number(searchParams.get('page')) || 1)
  const counts = useApprovalCounts()
  const list = useApprovalList(view, page)

  // §9.3: opening "My changes" marks the results seen, so the badge moves.
  const mineLoaded = view === 'mine' && list.isSuccess && !list.isPlaceholderData
  useEffect(() => {
    if (mineLoaded) void queryClient.invalidateQueries({ queryKey: [...APPROVALS_KEY, 'counts'] })
  }, [mineLoaded, queryClient])

  const go = (next: { tab?: ApprovalView; page?: number }) => {
    const params = new URLSearchParams()
    const tab = next.tab ?? view
    if (tab === 'mine' && canApprove) params.set('tab', 'mine')
    const p = next.page ?? (next.tab ? 1 : page)
    if (p > 1) params.set('page', String(p))
    const query = params.toString()
    router.push(`${pathname}${query ? `?${query}` : ''}`)
  }

  return (
    <>
      <PageHeader
        title="Approvals"
        subtitle={
          canApprove
            ? 'Changes to pages on the website that wait for an approver, and the changes you sent.'
            : 'The changes you sent for approval, and what became of them.'
        }
      />
      {canApprove && (
        <Tabs
          value={view}
          onChange={(_, tab: ApprovalView) => go({ tab })}
          sx={{ mb: 2, borderBottom: 1, borderColor: 'divider' }}
        >
          <Tab value="to-approve" label={tabLabel('To approve', counts.data?.toApprove)} />
          <Tab value="mine" label={tabLabel('My changes', counts.data?.myUnseenResults, 'new')} />
        </Tabs>
      )}
      {list.error ? (
        <ErrorNotice error={list.error} onRetry={() => void list.refetch()} />
      ) : (
        <>
          <RowList
            rows={list.data?.items}
            rowKey={(c) => c.id}
            loading={list.isPending}
            empty={
              view === 'to-approve'
                ? 'Nothing is waiting for your approval.'
                : 'You haven’t sent any changes for approval.'
            }
            renderRow={(c) =>
              view === 'to-approve' ? <ToApproveRow change={c} /> : <MineRow change={c} />
            }
          />
          {list.data && list.data.pagination.total > list.data.pagination.limit && (
            <Pager
              page={list.data.pagination.page}
              pageSize={list.data.pagination.limit}
              total={list.data.pagination.total}
              onPageChange={(p) => go({ page: p })}
            />
          )}
        </>
      )}
    </>
  )
}

function tabLabel(label: string, count: number | undefined, word?: string) {
  if (!count) return label
  return (
    <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
      <span>{label}</span>
      <Chip
        size="small"
        color="primary"
        label={count}
        aria-label={word ? `${count} ${word}` : `${count} waiting`}
      />
    </Stack>
  )
}

function Title({ change }: { change: ContentChange }) {
  return (
    <Stack
      component="span"
      direction="row"
      spacing={1}
      useFlexGap
      sx={{ alignItems: 'center', flexWrap: 'wrap' }}
    >
      <Box component="span" sx={{ fontWeight: 500 }}>
        {change.item.title}
      </Box>
      <Chip
        component="span"
        size="small"
        variant="outlined"
        label={CHANGE_ACTION_LABEL[change.action]}
      />
      <Typography component="span" variant="caption" color="text.secondary">
        {languagesLabel(change.languages)} · {change.item.contentTypeKey}
      </Typography>
    </Stack>
  )
}

const sentLine = (c: ContentChange) =>
  `${c.sentBy ? `Sent by ${c.sentBy.name}` : 'Sent'} ${formatDateTime(c.sentAt)}${
    // The backend moves updatedAt when the change is decided too; only a
    // waiting change's tells of the sender's update.
    c.status === 'PENDING' && c.updatedAt !== c.sentAt
      ? `, updated ${formatDateTime(c.updatedAt)}`
      : ''
  }`

function ToApproveRow({ change }: { change: ContentChange }) {
  return (
    <ListItem disablePadding>
      <ListItemButton component={NextLink} href={changeHref(change.id)}>
        <ListItemText primary={<Title change={change} />} secondary={sentLine(change)} />
        <Typography variant="body2" color="primary" sx={{ ml: 2, flexShrink: 0 }}>
          Review
        </Typography>
      </ListItemButton>
    </ListItem>
  )
}

function MineRow({ change }: { change: ContentChange }) {
  const reviewed =
    change.reviewedAt &&
    `${change.status === 'REJECTED' ? 'Rejected' : 'Approved'}${
      change.reviewedBy ? ` by ${change.reviewedBy.name}` : ''
    } ${formatDateTime(change.reviewedAt)}`
  return (
    <ListItem
      secondaryAction={
        <Stack direction="row" spacing={1}>
          <Button
            size="small"
            component={NextLink}
            href={`${contentTypeHref(change.item.contentTypeKey)}/${change.item.id}`}
          >
            Open page
          </Button>
          {change.status === 'PENDING' && (
            <WithdrawButton
              size="small"
              changeId={change.id}
              itemId={change.item.id}
              action={change.action}
              title={change.item.title}
            />
          )}
        </Stack>
      }
      sx={{ pr: change.status === 'PENDING' ? 26 : 16 }}
    >
      <ListItemButton component={NextLink} href={changeHref(change.id)} sx={{ mx: -2, px: 2 }}>
        <ListItemText
          primary={
            <Stack component="span" direction="row" spacing={1} sx={{ alignItems: 'center' }}>
              <Title change={change} />
              <ChangeStatusChip status={change.status} />
              {!change.seen && change.status !== 'PENDING' && (
                <Chip component="span" size="small" color="primary" label="New" />
              )}
            </Stack>
          }
          secondary={
            <>
              <Box component="span" sx={{ display: 'block' }}>
                {sentLine(change)}
                {reviewed && (change.status === 'APPROVED' || change.status === 'REJECTED')
                  ? ` · ${reviewed}`
                  : ''}
              </Box>
              {change.comment && (
                <Box component="span" sx={{ display: 'block', whiteSpace: 'pre-wrap' }}>
                  Comment: “{change.comment}”
                </Box>
              )}
            </>
          }
        />
      </ListItemButton>
    </ListItem>
  )
}
