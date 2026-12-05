'use client'

import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Stack from '@mui/material/Stack'
import TextField from '@mui/material/TextField'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { NewPasswordFields } from '@/components/PasswordFields'
import { useMe, useReloadMe } from '@/components/session'
import { Notice, PageHeader, Panel } from '@/components/ui'
import { api, ApiError } from '@/lib/api/client'
import { describeError } from '@/lib/errors'
import { notify } from '@/lib/notify'
import { checkNewPassword, hasErrors, type NewPasswordErrors } from '@/lib/passwords'

// cms-access-and-workflow.md §3 C: Change password screen. Forced after a
// temporary password, and reachable from the user menu.
export function ChangePasswordForm() {
  const me = useMe()
  const router = useRouter()
  const reloadMe = useReloadMe()
  const [fieldErrors, setFieldErrors] = useState<NewPasswordErrors & { current?: string }>({})
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const currentPassword = String(form.get('currentPassword') ?? '')
    const newPassword = String(form.get('newPassword') ?? '')
    const errors = {
      ...checkNewPassword(newPassword, String(form.get('confirm') ?? '')),
      ...(currentPassword ? {} : { current: 'Enter your current password.' }),
    }
    setFieldErrors(errors)
    setError(null)
    if (hasErrors(errors)) return

    setBusy(true)
    try {
      // The handler swaps in the new token pair; the backend ends every other session.
      await api.json('/api/auth/change-password', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ currentPassword, newPassword }),
      })
      await reloadMe()
      notify('Password changed.', 'success')
      router.replace('/')
    } catch (caught) {
      setBusy(false)
      if (caught instanceof ApiError && caught.status === 401) {
        // The client has already refreshed once and retried, so this 401 is
        // the backend's answer about the password, not an expired token.
        setFieldErrors({ current: 'Current password is incorrect' })
      } else if (caught instanceof ApiError && caught.status === 400) {
        setError(caught.message)
      } else {
        setError(describeError(caught))
      }
    }
  }

  return (
    <Box sx={{ maxWidth: 480 }}>
      <PageHeader
        title={me.mustChangePassword ? 'Change password (required)' : 'Change password'}
      />
      {me.mustChangePassword && (
        <Notice severity="warning">
          You signed in with a temporary password. Choose your own password to continue.
        </Notice>
      )}
      <Panel>
        <Stack component="form" spacing={2} onSubmit={onSubmit} noValidate>
          {error && <Alert severity="error">{error}</Alert>}
          <TextField
            name="currentPassword"
            label="Current password"
            type="password"
            autoComplete="current-password"
            required
            fullWidth
            autoFocus
            error={!!fieldErrors.current}
            helperText={fieldErrors.current}
          />
          <NewPasswordFields errors={fieldErrors} />
          <Box>
            <Button type="submit" variant="contained" loading={busy}>
              Change password
            </Button>
          </Box>
        </Stack>
      </Panel>
    </Box>
  )
}
