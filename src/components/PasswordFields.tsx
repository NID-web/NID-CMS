'use client'

import TextField from '@mui/material/TextField'
import { PASSWORD_MAX, PASSWORD_MIN, type NewPasswordErrors } from '@/lib/passwords'

/** "New password" and "Confirm new password", shared by screens C and D. */
export function NewPasswordFields({
  errors,
  autoFocus = false,
}: {
  errors: NewPasswordErrors
  autoFocus?: boolean
}) {
  return (
    <>
      <TextField
        name="newPassword"
        label="New password"
        type="password"
        autoComplete="new-password"
        required
        fullWidth
        autoFocus={autoFocus}
        error={!!errors.newPassword}
        // No maxLength: it would silently cut a pasted password short.
        helperText={errors.newPassword ?? `${PASSWORD_MIN} to ${PASSWORD_MAX} characters.`}
      />
      <TextField
        name="confirm"
        label="Confirm new password"
        type="password"
        autoComplete="new-password"
        required
        fullWidth
        error={!!errors.confirm}
        helperText={errors.confirm}
      />
    </>
  )
}
