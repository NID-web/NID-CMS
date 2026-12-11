'use client'

import ArrowBackOutlined from '@mui/icons-material/ArrowBackOutlined'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import DialogTitle from '@mui/material/DialogTitle'
import Stack from '@mui/material/Stack'
import TextField from '@mui/material/TextField'
import Typography from '@mui/material/Typography'
import NextLink from 'next/link'
import { useRouter } from 'next/navigation'
import { useMemo, useState } from 'react'
import { PageComparison } from '@/components/content/PageComparison'
import { useMe } from '@/components/session'
import { contentTypeHref } from '@/components/shell/nav'
import {
  ConfirmDialog,
  ErrorNotice,
  Loading,
  NoPermission,
  Notice,
  PageHeader,
} from '@/components/ui'
import { ApiError, bodyMessage, cms, ForbiddenError } from '@/lib/api/client'
import {
  canApproveSomething,
  CHANGE_ACTION_PHRASE,
  languagesLabel,
  proposedItem,
  type ChangeDetail,
} from '@/lib/approvals'
import type { Item } from '@/lib/content-form'
import { formatDateTime } from '@/lib/dates'
import { describeError } from '@/lib/errors'
import { notify } from '@/lib/notify'
import { badRequestMessages } from '@/lib/save-errors'
import { useDepartments } from '../../departments/queries'
import { useContentForm, useContentTypes, useTagGroups } from '../../content/queries'
import { useAfterChange, useApprovalChange } from '../queries'
import { ChangeStatusChip } from '../status-chip'
import { WithdrawButton } from '../withdraw-button'

const LIST = '/approvals'

const HEADING: Record<ChangeDetail['action'], string> = {
  EDIT: 'Change to',
  PUBLISH: 'Publish',
  UNPUBLISH: 'Unpublish',
  DELETE: 'Delete',
}

/**
 * cms-access-and-workflow.md §5.5: one change reviewed against the live
 * page (GET /cms/approvals/{id}, cms-guide.md §9.3), then approved, or
 * rejected with a comment for the sender. Its sender sees it here too, and
 * may withdraw it.
 */
export function ApprovalScreen({ id }: { id: string }) {
  const changeId = Number(id)
  const valid = Number.isInteger(changeId) && changeId > 0
  const change = useApprovalChange(valid ? changeId : null)
  const back = (
    <Button component={NextLink} href={LIST} startIcon={<ArrowBackOutlined />}>
      Back to approvals
    </Button>
  )

  if (change.error instanceof ForbiddenError) return <NoPermission />
  if (!valid || (change.error instanceof ApiError && change.error.status === 404)) {
    return (
      <>
        <PageHeader title="Approval" actions={back} />
        <Notice severity="warning">This change doesn’t exist.</Notice>
      </>
    )
  }
  if (change.error) {
    return (
      <>
        <PageHeader title="Approval" actions={back} />
        <ErrorNotice error={change.error} onRetry={() => void change.refetch()} />
      </>
    )
  }
  if (!change.data) return <Loading />
  return <Review change={change.data} back={back} onReload={() => void change.refetch()} />
}

function Review({
  change,
  back,
  onReload,
}: {
  change: ChangeDetail
  back: React.ReactNode
  onReload: () => void
}) {
  const me = useMe()
  const router = useRouter()
  const afterChange = useAfterChange()
  const form = useContentForm(change.item.contentTypeKey)
  const tagGroups = useTagGroups()
  const departments = useDepartments()
  const types = useContentTypes()
  const [approving, setApproving] = useState(false)
  const [rejecting, setRejecting] = useState(false)
  const [busy, setBusy] = useState(false)
  // A 400 on approve: the change no longer passes the save rules (§9.3).
  const [failedChecks, setFailedChecks] = useState<string[] | null>(null)
  const [refusal, setRefusal] = useState<string | null>(null)

  const pending = change.status === 'PENDING'
  const mine = change.sentBy?.id === me.id
  // Display only: the backend checks approve for the page's department and
  // every language the change touches (§9.2, cms-guide.md §11.1 point 5).
  const mayReview = pending && !mine && canApproveSomething(me)
  const live = change.live as unknown as Item
  const proposed = useMemo(
    () =>
      change.proposed && form.data
        ? proposedItem(live, change.proposed, {
            form: form.data,
            refs: change.refs,
            tagGroups: tagGroups.data,
            departments: departments.data,
            typeName: (key) => types.data?.find((t) => t.key === key)?.displayName,
          })
        : null,
    [change, live, form.data, tagGroups.data, departments.data, types.data],
  )

  async function approve() {
    setBusy(true)
    setRefusal(null)
    setFailedChecks(null)
    try {
      const { error, response } = await cms.POST('/cms/approvals/{id}/approve', {
        params: { path: { id: change.id } },
      })
      if (response.ok) {
        notify(
          change.action === 'EDIT'
            ? `Approved. The change to “${change.item.title}” is live.`
            : `Approved. “${change.item.title}” is ${pastTense(change.action)}.`,
          'success',
        )
        await afterChange(change.item.id)
        router.push(LIST)
        return
      }
      if (response.status === 400) {
        setFailedChecks(badRequestMessages(error))
        return
      }
      throw new ApiError(response.status, bodyMessage(error) ?? response.statusText, error)
    } catch (e) {
      // 409: no longer waiting (withdrawn, or someone else decided it).
      setRefusal(describeError(e))
      if (e instanceof ApiError && e.status === 409) onReload()
    } finally {
      setBusy(false)
      setApproving(false)
    }
  }

  const sentence = `${change.sentBy?.name ?? 'Someone'} sent ${CHANGE_ACTION_PHRASE[
    change.action
  ].replace('this page', `“${change.item.title}”`)} on ${formatDateTime(change.sentAt)}${
    change.status === 'PENDING' && change.updatedAt !== change.sentAt
      ? ` (updated ${formatDateTime(change.updatedAt)})`
      : ''
  }.`

  return (
    <>
      <PageHeader
        title={`${HEADING[change.action]} “${change.item.title}”`}
        subtitle={
          <Stack
            component="span"
            direction="row"
            spacing={1}
            sx={{ alignItems: 'center', flexWrap: 'wrap' }}
            useFlexGap
          >
            <ChangeStatusChip status={change.status} />
            <span>
              {mine ? 'You sent it' : `Sent by ${change.sentBy?.name ?? 'someone'}`}{' '}
              {formatDateTime(change.sentAt)} · {languagesLabel(change.languages)}
            </span>
          </Stack>
        }
        actions={
          <>
            {back}
            <Button
              component={NextLink}
              href={`${contentTypeHref(change.item.contentTypeKey)}/${change.item.id}`}
            >
              Open page
            </Button>
            {pending && mine && (
              <WithdrawButton
                variant="outlined"
                changeId={change.id}
                itemId={change.item.id}
                action={change.action}
                title={change.item.title}
                onDone={() => router.push(LIST)}
              />
            )}
            {mayReview && (
              <>
                <Button variant="outlined" color="error" onClick={() => setRejecting(true)}>
                  Reject
                </Button>
                <Button variant="contained" onClick={() => setApproving(true)} disabled={busy}>
                  Approve
                </Button>
              </>
            )}
          </>
        }
      />

      <Outcome change={change} mine={mine} sentence={sentence} />
      {refusal && <Notice severity="error">{refusal}</Notice>}
      {failedChecks && (
        <Notice
          severity="error"
          title="This change no longer passes the checks"
          action={
            <Button color="inherit" size="small" onClick={() => setRejecting(true)}>
              Reject with a comment
            </Button>
          }
        >
          <Box component="ul" sx={{ m: 0, mb: 1, pl: 2.5 }}>
            {failedChecks.map((m) => (
              <li key={m}>{m}</li>
            ))}
          </Box>
          Something it refers to changed since it was sent, so it can’t be approved as it is. Reject
          it with a comment saying what to fix, and the sender can send it again.
        </Notice>
      )}

      {form.error ? (
        <ErrorNotice error={form.error} onRetry={() => void form.refetch()} />
      ) : !form.data ? (
        <Loading />
      ) : change.action === 'EDIT' && proposed ? (
        <PageComparison
          form={form.data}
          left={{ label: 'The page now', item: live }}
          right={{ label: 'Proposed', item: proposed }}
          changed={change.changedParts}
        />
      ) : (
        <>
          <Typography variant="subtitle1" component="h2" sx={{ mb: 1 }}>
            The page now
          </Typography>
          <PageComparison
            form={form.data}
            left={{ label: 'The page now', item: live }}
            changed={[]}
          />
        </>
      )}

      <ConfirmDialog
        open={approving}
        title="Approve this change?"
        confirmLabel="Approve"
        busy={busy}
        onConfirm={() => void approve()}
        onClose={() => setApproving(false)}
      >
        {change.action === 'EDIT'
          ? `The proposed content of “${change.item.title}” goes live now, as a new version.`
          : `“${change.item.title}” is ${pastTense(change.action)} now.`}
      </ConfirmDialog>
      {rejecting && (
        <RejectDialog
          change={change}
          onClose={() => setRejecting(false)}
          onRejected={async () => {
            await afterChange(change.item.id)
            router.push(LIST)
          }}
        />
      )}
    </>
  )
}

const pastTense = (action: ChangeDetail['action']) =>
  ({ EDIT: 'changed', PUBLISH: 'published', UNPUBLISH: 'unpublished', DELETE: 'deleted' })[action]

/** Where the change stands: what it asks for while waiting, then what became of it. */
function Outcome({
  change,
  mine,
  sentence,
}: {
  change: ChangeDetail
  mine: boolean
  sentence: string
}) {
  const by = change.reviewedBy ? ` by ${change.reviewedBy.name}` : ''
  const when = change.reviewedAt ? ` on ${formatDateTime(change.reviewedAt)}` : ''
  switch (change.status) {
    case 'PENDING':
      return (
        <Notice severity="warning">
          {sentence}{' '}
          {change.action === 'EDIT'
            ? 'The page on the website stays as it is until the change is approved.'
            : 'Nothing happens to the page until it is approved.'}
          {mine && ' You can update it by saving the page again, or withdraw it.'}
        </Notice>
      )
    case 'APPROVED':
      return <Notice severity="success">{`${sentence} Approved${by}${when}.`}</Notice>
    case 'REJECTED':
      return (
        <Notice severity="error" title={`Rejected${by}${when}`}>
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
            {change.comment}
          </Typography>
          {sentence}
          {mine && ' Change the page and send it again.'}
        </Notice>
      )
    case 'WITHDRAWN':
      return <Notice>{`${sentence} It was withdrawn by its sender.`}</Notice>
    case 'CANCELLED':
      return <Notice>{`${sentence} It was cancelled: the page was deleted.`}</Notice>
  }
}

/** §9.3 reject: `{ comment }` (required), shown to the sender. */
function RejectDialog({
  change,
  onClose,
  onRejected,
}: {
  change: ChangeDetail
  onClose: () => void
  onRejected: () => Promise<void>
}) {
  const [comment, setComment] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function reject() {
    if (!comment.trim()) {
      setError('Write what the sender should change.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      const { error: body, response } = await cms.POST('/cms/approvals/{id}/reject', {
        params: { path: { id: change.id } },
        body: { comment: comment.trim() },
      })
      if (!response.ok) {
        throw new ApiError(response.status, bodyMessage(body) ?? response.statusText, body)
      }
      notify(
        `Rejected. ${change.sentBy?.name ?? 'The sender'} sees your comment and can send it again.`,
        'success',
      )
      await onRejected()
    } catch (e) {
      setError(describeError(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open onClose={busy ? undefined : onClose} maxWidth="sm" fullWidth>
      <DialogTitle>Reject this change?</DialogTitle>
      <DialogContent>
        <Typography sx={{ mb: 2 }}>
          It goes back to {change.sentBy?.name ?? 'its sender'} with your comment. Nothing on the
          website changes.
        </Typography>
        <TextField
          label="Comment"
          required
          multiline
          minRows={3}
          fullWidth
          autoFocus
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          error={!!error}
          helperText={error ?? 'What should be changed before it is sent again.'}
        />
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={busy}>
          Cancel
        </Button>
        <Button variant="contained" color="error" onClick={() => void reject()} loading={busy}>
          Reject
        </Button>
      </DialogActions>
    </Dialog>
  )
}
