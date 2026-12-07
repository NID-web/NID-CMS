import 'server-only'

import { createHash } from 'node:crypto'
import type { components } from '@/lib/api/schema'

type TokenResponse = components['schemas']['TokenResponseDto']

/** What a refresh call to the backend came back with. Only `tokens` is remembered. */
export type RefreshResult =
  | { ok: true; tokens: TokenResponse }
  | { ok: false; status: number; error: unknown; statusText: string }

export const REFRESH_GRACE_MS = 30_000
export const REFRESH_GRACE_MAX_ENTRIES = 1_000

/**
 * A safety net for refresh-token rotation (cms-access-and-workflow.md §3 E).
 *
 * Why it exists: the backend rotates the refresh token on every refresh and
 * treats an old one coming back as theft, ending all of the user's sessions.
 * The browser client never sends two refreshes at once, but it can't stop a
 * page from being reloaded or navigated away from mid-refresh: the backend has
 * already rotated the token, our response with the new cookies is lost, and the
 * reloaded page refreshes again with the old token. That happened on 7 Dec 2026
 * (a reload 130 ms into a refresh logged the Super Admin out everywhere). So
 * for 30 seconds after a refresh this remembers the new pair, keyed by a hash
 * of the old refresh token, and hands the same pair back if the old token
 * returns. A refresh still on its way to the backend is shared the same way.
 *
 * It is only a partial fix. It lives in this server's memory, so on serverless
 * (Vercel) the second request may land on another instance that has never seen
 * the first, and the backend will still call it theft. The real fix is a short
 * grace period in the backend itself (BUILD-PROMPTS.md, "For Sharmila" #2).
 *
 * The trade-off is the same as the backend's would be: whoever holds a refresh
 * token that was used in the last 30 seconds gets the pair that replaced it.
 * Tokens are never logged, and the map holds only hashes of the old ones.
 */
export function createRefreshGrace({
  now = () => Date.now(),
  ttlMs = REFRESH_GRACE_MS,
  maxEntries = REFRESH_GRACE_MAX_ENTRIES,
}: { now?: () => number; ttlMs?: number; maxEntries?: number } = {}) {
  interface Entry {
    result: Promise<RefreshResult>
    expiresAt: number
    /** Hash of the refresh token it was replaced with, so a logout can drop it. */
    replacedBy?: string
  }
  // A Map keeps insertion order, and every entry lives for the same ttl, so
  // the oldest (and first to expire) is always at the front.
  const entries = new Map<string, Entry>()

  function prune() {
    const time = now()
    for (const [key, entry] of entries) {
      if (entry.expiresAt > time && entries.size <= maxEntries) break
      entries.delete(key)
    }
  }

  return {
    /** Refreshes with `refreshToken` through `call`, unless it was used within the window. */
    refresh(refreshToken: string, call: () => Promise<RefreshResult>): Promise<RefreshResult> {
      prune()
      const key = hash(refreshToken)
      const known = entries.get(key)
      if (known) return known.result

      const result = call()
      const entry: Entry = { result, expiresAt: now() + ttlMs }
      entries.set(key, entry)
      prune()
      result.then(
        (outcome) => {
          if (entries.get(key) !== entry) return
          if (!outcome.ok) {
            // Nothing to replay: the backend said no, or the token was never
            // used (a 5xx), so the next attempt must reach the backend.
            entries.delete(key)
            return
          }
          // The window runs from the successful refresh; move it to the back.
          entries.delete(key)
          entry.expiresAt = now() + ttlMs
          entry.replacedBy = hash(outcome.tokens.refreshToken)
          entries.set(key, entry)
        },
        () => {
          if (entries.get(key) === entry) entries.delete(key)
        },
      )
      return result
    },

    /** §3 F: after a logout, the pair that replaced an old token must not be handed out again. */
    forget(refreshToken: string) {
      const gone = hash(refreshToken)
      for (const [key, entry] of entries) {
        if (entry.replacedBy === gone) entries.delete(key)
      }
    },

    /** For tests. */
    get size() {
      prune()
      return entries.size
    },
  }
}

function hash(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

/** One per server instance; see createRefreshGrace for why that's only a partial fix. */
export const refreshGrace = createRefreshGrace()
