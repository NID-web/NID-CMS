import { ApiError } from '@/lib/api/client'

// cms-access-and-workflow.md §3: passwords are 8–72 characters (bcrypt's
// limit). Checked here for a quick answer; the backend checks again.
export const PASSWORD_MIN = 8
export const PASSWORD_MAX = 72

export interface NewPasswordErrors {
  newPassword?: string
  confirm?: string
}

/** Screens C and D: the new password's length, and that both entries match. */
export function checkNewPassword(newPassword: string, confirm: string): NewPasswordErrors {
  const errors: NewPasswordErrors = {}
  if (newPassword.length < PASSWORD_MIN || newPassword.length > PASSWORD_MAX) {
    errors.newPassword = `Use ${PASSWORD_MIN} to ${PASSWORD_MAX} characters.`
  }
  if (confirm !== newPassword) errors.confirm = "The passwords don't match."
  return errors
}

export const hasErrors = (errors: object) => Object.keys(errors).length > 0

/**
 * §3 C: the backend answers 400 both for a wrong current password and for a
 * new one it won't take. Its ValidationPipe always sends `message` as a list;
 * the wrong password is AuthService.changePassword's own BadRequestException,
 * a single string (NID-backend src/auth/auth.service.ts).
 */
export function isWrongCurrentPassword(error: unknown): boolean {
  if (!(error instanceof ApiError) || error.status !== 400) return false
  const body = error.body
  return (
    !!body &&
    typeof body === 'object' &&
    typeof (body as { message?: unknown }).message === 'string'
  )
}
