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
