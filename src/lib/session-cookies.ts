// Cookie names shared by the server (which sets them), proxy.ts (which checks
// they exist) and the browser client (which reads only the expiry). No secrets
// here: the tokens themselves are httpOnly and never reach browser code.

/** The access token. httpOnly. */
export const ACCESS_COOKIE = 'nid_at'

/** The refresh token. httpOnly, sent only to /api/auth/*. */
export const REFRESH_COOKIE = 'nid_rt'
export const REFRESH_COOKIE_PATH = '/api/auth'

/**
 * When the access token expires (epoch ms). Readable by the browser so it can
 * refresh shortly before expiry, and by proxy.ts as the sign that a session
 * exists, since nid_rt is scoped to /api/auth and page requests never carry it.
 */
export const ACCESS_EXPIRY_COOKIE = 'nid_at_exp'

// cms-access-and-workflow.md §3: the refresh token lasts 7 days.
export const REFRESH_LIFETIME_SECONDS = 7 * 24 * 60 * 60

/** Reads nid_at_exp from a `document.cookie`-style string. */
export function parseAccessExpiry(cookieHeader: string): number | null {
  for (const part of cookieHeader.split(';')) {
    const [name, ...rest] = part.trim().split('=')
    if (name === ACCESS_EXPIRY_COOKIE) {
      const value = Number(rest.join('='))
      return Number.isFinite(value) && value > 0 ? value : null
    }
  }
  return null
}
