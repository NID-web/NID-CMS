'use client'

import Button from '@mui/material/Button'
import Stack from '@mui/material/Stack'
import Typography from '@mui/material/Typography'
import NextLink from 'next/link'
import { Notice } from '@/components/ui'
import { useMe } from '@/components/session'
import { CHANGE_ACTION_PHRASE, type PendingChange, type Rejection } from '@/lib/approvals'
import type { Item } from '@/lib/content-form'
import { formatDateTime } from '@/lib/dates'
import { WithdrawButton } from '../../../approvals/withdraw-button'

export const approvalHref = (changeId: number) => `/approvals/${changeId}`

/**
 * §9.3 `pendingChange`: "Change sent by X on <date>". The sender may update
 * or withdraw it; anyone else sees the page read-only until it's decided
 * (§9.1 point 4), and an approver gets a way to review it.
 */
export function PendingBanner({ item }: { item: Item }) {
  const change = item.pendingChange as PendingChange
  const sent = formatDateTime(change.sentAt)
  const updated =
    change.updatedAt !== change.sentAt ? ` (updated ${formatDateTime(change.updatedAt)})` : ''
  const mayReview = !change.mine && (item.can.approve || item.can.approveHindi)

  let title: string
  let text: string
  if (change.mine) {
    title = 'Waiting for approval'
    text = `You sent ${CHANGE_ACTION_PHRASE[change.action]} on ${sent}${updated}.`
    if (change.action === 'EDIT') {
      text +=
        ' The form shows your proposed version, not the page on the website, which stays as it is until an approver approves it. Saving again updates your change.'
    } else if (change.action === 'PUBLISH') {
      text +=
        ' You can keep editing the draft: the approver approves it as it is when they look at it.'
    } else {
      text += ' To make other changes, withdraw it first.'
    }
  } else {
    title = 'A change is waiting for approval'
    text = `${change.sentBy?.name ?? 'Someone'} sent ${CHANGE_ACTION_PHRASE[change.action]} on ${sent}${updated}. Until it’s approved, rejected or withdrawn, nobody else can change this page, so it’s shown read-only.`
  }

  return (
    <Notice
      severity="warning"
      title={title}
      action={
        <Stack direction="row" spacing={1}>
          {mayReview && (
            <Button
              color="inherit"
              size="small"
              component={NextLink}
              href={approvalHref(change.id)}
            >
              Review
            </Button>
          )}
          {change.mine && (
            <>
              <Button
                color="inherit"
                size="small"
                component={NextLink}
                href={approvalHref(change.id)}
              >
                Details
              </Button>
              <WithdrawButton
                color="inherit"
                size="small"
                changeId={change.id}
                itemId={item.id}
                action={change.action}
                title={item.title}
              />
            </>
          )}
        </Stack>
      }
    >
      {text}
    </Notice>
  )
}

/**
 * §9.3 `lastRejection`: the latest change was rejected and nothing newer was
 * sent. The sender can start again from what they sent.
 */
export function RejectionBanner({
  rejection,
  onStartFrom,
  busy,
}: {
  rejection: Rejection
  /** Loads the rejected proposal into the form; offered to its sender only. */
  onStartFrom?: () => void
  busy?: boolean
}) {
  const me = useMe()
  const mine = rejection.sentBy?.id === me.id
  const who = rejection.reviewedBy?.name ?? 'An approver'
  const whose = mine ? 'your' : `${rejection.sentBy?.name ?? 'someone'}’s`
  const what =
    rejection.action === 'EDIT'
      ? `${whose} change`
      : `${whose} request to ${rejection.action.toLowerCase()} this page`
  return (
    <Notice
      severity="error"
      title={`${who} rejected ${what} on ${formatDateTime(rejection.reviewedAt)}`}
      action={
        mine &&
        rejection.action === 'EDIT' &&
        onStartFrom && (
          <Button color="inherit" size="small" onClick={onStartFrom} loading={busy}>
            Start from my change
          </Button>
        )
      }
    >
      <Typography
        variant="body2"
        component="blockquote"
        sx={{
          m: 0,
          mb: 0.5,
          pl: 1.5,
          borderLeft: 3,
          borderColor: 'error.light',
          whiteSpace: 'pre-wrap',
        }}
      >
        {rejection.comment}
      </Typography>
      {mine && (
        <Typography variant="body2">
          {rejection.action === 'EDIT'
            ? 'Change the page and send it again. “Start from my change” puts what you sent back into the form.'
            : 'You can send it again once the page is ready.'}
        </Typography>
      )}
    </Notice>
  )
}
