'use client'

import Alert, { type AlertColor } from '@mui/material/Alert'
import AlertTitle from '@mui/material/AlertTitle'
import Button from '@mui/material/Button'
import { describeError } from '@/lib/errors'

/** An inline message inside a screen. */
export function Notice({
  severity = 'info',
  title,
  action,
  children,
}: {
  severity?: AlertColor
  title?: string
  action?: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <Alert severity={severity} action={action} sx={{ mb: 2 }}>
      {title && <AlertTitle>{title}</AlertTitle>}
      {children}
    </Alert>
  )
}

/**
 * A failed load or action, in plain language (describeError). Renders nothing
 * when the client is already leaving for /login or /change-password.
 */
export function ErrorNotice({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const message = describeError(error)
  if (!message) return null
  return (
    <Notice
      severity="error"
      action={
        onRetry && (
          <Button color="inherit" size="small" onClick={onRetry}>
            Try again
          </Button>
        )
      }
    >
      {message}
    </Notice>
  )
}
