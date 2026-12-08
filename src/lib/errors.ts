import {
  ApiError,
  bodyMessage,
  ForbiddenError,
  NetworkError,
  PasswordChangeRequiredError,
  SessionExpiredError,
} from '@/lib/api/client'

// NestJS's defaults when a guard refuses without saying why: they add nothing
// to "You don't have permission".
const GENERIC_FORBIDDEN = new Set(['Forbidden', 'Forbidden resource'])

export const NO_PERMISSION = "You don't have permission"

/**
 * The one place an error becomes words for the user, for snackbars and inline
 * alerts alike. Null when there is nothing to say because the client is
 * already on its way to /login or /change-password.
 */
export function describeError(error: unknown): string | null {
  if (error instanceof SessionExpiredError || error instanceof PasswordChangeRequiredError) {
    return null
  }
  // cms-access-and-workflow.md §3 G: a 403 without a password change pending.
  if (error instanceof ForbiddenError) {
    const reason = bodyMessage(error.body)
    return reason && !GENERIC_FORBIDDEN.has(reason)
      ? `${NO_PERMISSION}: ${reason}`
      : `${NO_PERMISSION} to do that.`
  }
  if (error instanceof NetworkError) return error.message
  if (error instanceof ApiError) {
    // Our own server answers 502 when it can't reach the backend.
    if (error.status === 502 || error.status === 504) {
      return 'The NID backend could not be reached. Try again in a moment.'
    }
    if (error.status >= 500) return 'Something went wrong on the server. Try again in a moment.'
    if (error.status === 429) return 'Too many requests. Wait a minute and try again.'
    // Any other refusal: the backend's own message, not a guess (CLAUDE.md).
    return error.message
  }
  return 'Something went wrong. Try again.'
}
