'use client'

import ContentCopyOutlined from '@mui/icons-material/ContentCopyOutlined'
import Button from '@mui/material/Button'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import DialogTitle from '@mui/material/DialogTitle'
import InputAdornment from '@mui/material/InputAdornment'
import Stack from '@mui/material/Stack'
import TextField from '@mui/material/TextField'
import Typography from '@mui/material/Typography'
import { useRef, useState } from 'react'
import { Notice } from '@/components/ui'
import { formatDateTime } from '@/lib/dates'
import { inviteLinkUrl, LINK_LIFETIME, type UserLink } from '@/lib/invite-link'
import { notify } from '@/lib/notify'

/**
 * Shows an invite or reset link once, with a Copy button
 * (cms-access-and-workflow.md §3 "Invite and password reset", screen H).
 * Only the backend ever saw the token before, and it keeps just a hash, so
 * closing this by accident would lose the link: a click outside or Escape
 * does nothing, only Done closes it. The token is never logged.
 */
export function LinkDialog({
  link,
  name,
  replacesEarlier = false,
  onClose,
}: {
  link: UserLink | null
  name: string
  /** A link from the user page: say it cancels any earlier one. */
  replacesEarlier?: boolean
  onClose: () => void
}) {
  const fieldRef = useRef<HTMLInputElement>(null)
  const [copied, setCopied] = useState(false)
  if (!link) return null

  const url = inviteLinkUrl(link, window.location.origin)
  const invite = link.purpose === 'INVITE'

  async function copy() {
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      notify('Link copied.', 'success')
    } catch {
      // No clipboard access (an old browser, or permission refused): select
      // the link so the usual shortcut copies it.
      fieldRef.current?.select()
      notify(
        'Couldn’t copy automatically. The link is selected: press Ctrl+C (⌘C on a Mac).',
        'warning',
      )
    }
  }

  function close() {
    setCopied(false)
    onClose()
  }

  return (
    <Dialog
      open
      // Only the Done button closes it (see above).
      onClose={() => undefined}
      maxWidth="sm"
      fullWidth
      aria-labelledby="link-dialog-title"
    >
      <DialogTitle id="link-dialog-title">
        {invite ? `Invite link for ${name}` : `Password reset link for ${name}`}
      </DialogTitle>
      <DialogContent>
        <Stack spacing={2}>
          <Notice severity="warning" title="This link is shown only once">
            Copy it now and share it with {name} yourself, on WhatsApp, Teams or in person. It won’t
            be shown again.{' '}
            {invite
              ? 'They open it to set their password.'
              : 'They open it to choose a new password.'}
          </Notice>
          <TextField
            label="Link"
            value={url}
            fullWidth
            inputRef={fieldRef}
            onFocus={(event) => event.target.select()}
            slotProps={{
              input: {
                readOnly: true,
                endAdornment: (
                  <InputAdornment position="end">
                    <Button
                      onClick={copy}
                      variant={copied ? 'outlined' : 'contained'}
                      startIcon={<ContentCopyOutlined />}
                    >
                      {copied ? 'Copied' : 'Copy'}
                    </Button>
                  </InputAdornment>
                ),
              },
            }}
          />
          <Typography variant="body2" color="text.secondary">
            Valid until {formatDateTime(link.expiresAt)} ({LINK_LIFETIME[link.purpose]}). It works
            once.
            {replacesEarlier && ' Any earlier link for this person no longer works.'}
          </Typography>
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={close} variant={copied ? 'contained' : 'text'}>
          Done
        </Button>
      </DialogActions>
    </Dialog>
  )
}
