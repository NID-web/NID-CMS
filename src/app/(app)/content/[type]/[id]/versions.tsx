'use client'

import CloseOutlined from '@mui/icons-material/CloseOutlined'
import HistoryOutlined from '@mui/icons-material/HistoryOutlined'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import DialogTitle from '@mui/material/DialogTitle'
import Divider from '@mui/material/Divider'
import Drawer from '@mui/material/Drawer'
import IconButton from '@mui/material/IconButton'
import List from '@mui/material/List'
import ListItem from '@mui/material/ListItem'
import ListItemButton from '@mui/material/ListItemButton'
import ListItemText from '@mui/material/ListItemText'
import Stack from '@mui/material/Stack'
import Tooltip from '@mui/material/Tooltip'
import Typography from '@mui/material/Typography'
import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { PageComparison } from '@/components/content/PageComparison'
import { ConfirmDialog, ErrorNotice, Loading, Notice } from '@/components/ui'
import { ApiError, bodyMessage, cms } from '@/lib/api/client'
import { CONTENT_ITEMS_KEY } from '@/lib/api/query-keys'
import {
  isLive,
  needsApproval,
  SENT_FOR_APPROVAL,
  versionItem,
  versionSource,
  type VersionSummary,
} from '@/lib/approvals'
import { conflictMessage } from '@/lib/content-actions'
import type { FormDefinition, Item } from '@/lib/content-form'
import { STATUS_LABEL } from '@/lib/content-list'
import { formatDateTime } from '@/lib/dates'
import { describeError } from '@/lib/errors'
import { notify } from '@/lib/notify'
import { badRequestMessages } from '@/lib/save-errors'
import { useAfterChange, useVersion, useVersions } from '../../../approvals/queries'

/**
 * §9.3 versions: the last 5 kept versions of the page, newest first. One can
 * be opened read-only beside the page now, and restored: its content comes
 * back as a new save (through approval like one), the slug, status and
 * department stay (§9.1 point 3).
 */
export function VersionsButton({
  item,
  form,
  restoreBlockedBy,
}: {
  item: Item
  form: FormDefinition
  /** Why restoring waits (unsaved changes, a change pending), or null. */
  restoreBlockedBy: string | null
}) {
  const [open, setOpen] = useState(false)
  const [opened, setOpened] = useState<VersionSummary | null>(null)
  const versions = useVersions(item.id, open)

  return (
    <>
      <Button startIcon={<HistoryOutlined />} onClick={() => setOpen(true)}>
        Versions
      </Button>
      <Drawer
        anchor="right"
        open={open}
        onClose={() => setOpen(false)}
        // Above the app bar, which sits above the menu drawer.
        sx={{ zIndex: (t) => t.zIndex.modal }}
        slotProps={{ paper: { sx: { width: { xs: '100%', sm: 400 } } } }}
      >
        <Box role="region" aria-label="Versions" sx={{ p: 2 }}>
          <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
            <Typography variant="h6" component="h2">
              Versions
            </Typography>
            <IconButton aria-label="Close versions" onClick={() => setOpen(false)}>
              <CloseOutlined />
            </IconButton>
          </Stack>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            Every save keeps a version; the last 5 are kept. Open one to see how it differs from the
            page now, and to restore it.
          </Typography>
          {versions.error ? (
            <ErrorNotice error={versions.error} onRetry={() => void versions.refetch()} />
          ) : !versions.data ? (
            <Loading />
          ) : versions.data.length === 0 ? (
            <Notice>No versions yet. The first save keeps the page as it was before it.</Notice>
          ) : (
            <List disablePadding>
              {versions.data.map((v, i) => (
                <Box key={v.number}>
                  {i > 0 && <Divider component="li" />}
                  <ListItem disablePadding>
                    <ListItemButton onClick={() => setOpened(v)}>
                      <ListItemText
                        primary={`Version ${v.number}${i === 0 ? ' (latest)' : ''}: ${versionSource(v)}`}
                        secondary={
                          <>
                            <Box component="span" sx={{ display: 'block' }}>
                              {v.createdBy ? `${v.createdBy.name}, ` : ''}
                              {formatDateTime(v.createdAt)}
                            </Box>
                            <Box component="span" sx={{ display: 'block' }}>
                              “{v.title}”
                            </Box>
                          </>
                        }
                      />
                    </ListItemButton>
                  </ListItem>
                </Box>
              ))}
            </List>
          )}
        </Box>
      </Drawer>
      {opened && (
        <VersionDialog
          item={item}
          form={form}
          summary={opened}
          restoreBlockedBy={restoreBlockedBy}
          onClose={() => setOpened(null)}
          onRestored={() => {
            setOpened(null)
            setOpen(false)
          }}
        />
      )}
    </>
  )
}

function VersionDialog({
  item,
  form,
  summary,
  restoreBlockedBy,
  onClose,
  onRestored,
}: {
  item: Item
  form: FormDefinition
  summary: VersionSummary
  restoreBlockedBy: string | null
  onClose: () => void
  onRestored: () => void
}) {
  const queryClient = useQueryClient()
  const afterChange = useAfterChange()
  const version = useVersion(item.id, summary.number)
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)
  const [refusal, setRefusal] = useState<string[] | null>(null)
  const viaApproval = needsApproval(item)
  const label = `Version ${summary.number}`

  async function restore() {
    setBusy(true)
    setRefusal(null)
    try {
      const { data, error, response } = await cms.POST(
        '/cms/content-items/{id}/versions/{number}/restore',
        {
          params: { path: { id: item.id, number: summary.number } },
          body: { expectedUpdatedAt: item.updatedAt },
        },
      )
      if (response.status === 202) {
        notify(SENT_FOR_APPROVAL.EDIT, 'success')
        await afterChange(item.id)
        onRestored()
        return
      }
      if (response.ok && data) {
        // The page as it now is: a new updatedAt, so the editor starts from it.
        queryClient.setQueryData([...CONTENT_ITEMS_KEY, 'item', item.id], data)
        void afterChange()
        void queryClient.invalidateQueries({
          queryKey: [...CONTENT_ITEMS_KEY, 'versions', item.id],
        })
        notify(`${label} restored.`, 'success')
        onRestored()
        return
      }
      if (response.status === 400) setRefusal(badRequestMessages(error))
      else if (response.status === 409) setRefusal([conflictMessage(error)])
      else throw new ApiError(response.status, bodyMessage(error) ?? response.statusText, error)
    } catch (e) {
      const message = describeError(e)
      if (message) setRefusal([message])
    } finally {
      setBusy(false)
      setAsking(false)
    }
  }

  return (
    <Dialog open onClose={busy ? undefined : onClose} maxWidth="lg" fullWidth scroll="paper">
      <DialogTitle>
        {label} of “{item.title}”
        <Typography variant="body2" color="text.secondary">
          {versionSource(summary)}
          {summary.createdBy ? ` by ${summary.createdBy.name}` : ''},{' '}
          {formatDateTime(summary.createdAt)}
        </Typography>
      </DialogTitle>
      <DialogContent dividers>
        {refusal && (
          <Notice severity="error" title={`${label} wasn’t restored`}>
            <Box component="ul" sx={{ m: 0, pl: 2.5 }}>
              {refusal.map((m) => (
                <li key={m}>{m}</li>
              ))}
            </Box>
          </Notice>
        )}
        {version.error ? (
          <ErrorNotice error={version.error} onRetry={() => void version.refetch()} />
        ) : !version.data ? (
          <Loading />
        ) : (
          <PageComparison
            form={form}
            left={{ label, item: versionItem(version.data, item) }}
            right={{ label: 'Now', item }}
            changed={version.data.changedFromNow}
          />
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={busy}>
          Close
        </Button>
        {item.can.edit && (
          <Tooltip title={restoreBlockedBy ?? ''}>
            <span>
              <Button
                variant="contained"
                onClick={() => setAsking(true)}
                disabled={!!restoreBlockedBy || !version.data || busy}
              >
                Restore this version
              </Button>
            </span>
          </Tooltip>
        )}
      </DialogActions>
      <ConfirmDialog
        open={asking}
        title={`Restore ${label.toLowerCase()}?`}
        confirmLabel={viaApproval ? 'Send for approval' : 'Restore'}
        busy={busy}
        onConfirm={() => void restore()}
        onClose={() => setAsking(false)}
      >
        This brings back the content of {label.toLowerCase()} only: its text, images, sections,
        links and the other parts of the form. The page’s status ({STATUS_LABEL[item.status]}) and
        slug ({item.slug}) stay as they are now. The restore is saved as a new version, so it can be
        undone the same way.
        {viaApproval
          ? ' The page is on the website, so the restored content is sent for approval and goes live once it is approved.'
          : isLive(item)
            ? ' The page is on the website, so the restored content goes live now.'
            : ''}
      </ConfirmDialog>
    </Dialog>
  )
}
