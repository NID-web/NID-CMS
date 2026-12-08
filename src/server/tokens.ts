// How long the backend's tokens live, so the cookies expire with them. We
// decode the JWTs without verifying them: the backend verifies every call, and
// these values only decide when the browser refreshes and when a cookie lapses.

const UNIT_MS: Record<string, number> = {
  ms: 1,
  s: 1000,
  m: 60_000,
  h: 3_600_000,
  d: 86_400_000,
}

/** Parses the backend's `accessTokenExpiresIn` ("15m", "900s", "900"). */
export function parseDuration(value: string): number | null {
  const match = /^\s*(\d+(?:\.\d+)?)\s*(ms|s|m|h|d)?\s*$/i.exec(value)
  if (!match) return null
  const unit = (match[2] ?? 's').toLowerCase()
  return Math.round(Number(match[1]) * UNIT_MS[unit])
}

/** The JWT's `exp` claim in epoch ms, or null if the token isn't a readable JWT. */
export function jwtExpiry(token: string): number | null {
  const payload = token.split('.')[1]
  if (!payload) return null
  try {
    const json = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as unknown
    const exp = (json as { exp?: unknown }).exp
    return typeof exp === 'number' && Number.isFinite(exp) ? exp * 1000 : null
  } catch {
    return null
  }
}

// cms-access-and-workflow.md §3: the access token lasts 15 minutes. Used only
// if the backend's response can't be read at all.
const DEFAULT_LIFETIME_MS = 15 * 60_000

/** When the access token expires (epoch ms): its `exp`, else `accessTokenExpiresIn`. */
export function accessTokenExpiry(token: string, expiresIn: string, now = Date.now()): number {
  const exp = jwtExpiry(token)
  if (exp !== null && exp > now) return exp
  return now + (parseDuration(expiresIn) ?? DEFAULT_LIFETIME_MS)
}

// cms-access-and-workflow.md §3: the refresh token lasts 7 days. Used only if
// the token carries no readable `exp`.
const DEFAULT_REFRESH_LIFETIME_MS = 7 * 86_400_000

/**
 * When the refresh token expires (epoch ms): its `exp`, else 7 days from now.
 * The cookie follows the token, so it never outlives what the backend accepts
 * and never vanishes while the token still works.
 */
export function refreshTokenExpiry(token: string, now = Date.now()): number {
  const exp = jwtExpiry(token)
  if (exp !== null && exp > now) return exp
  return now + DEFAULT_REFRESH_LIFETIME_MS
}
