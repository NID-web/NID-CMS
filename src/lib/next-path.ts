const BASE = 'http://cms.invalid'

/**
 * Where to go after login: `next` only if it is a path on this app, else /.
 * Anything that resolves to another origin ("//evil.example", "/\evil",
 * "https://…", control characters the URL parser strips) is an open redirect
 * and is dropped.
 */
export function safeNextPath(next: string | null | undefined): string {
  if (!next || !next.startsWith('/')) return '/'
  let url: URL
  try {
    url = new URL(next, BASE)
  } catch {
    return '/'
  }
  if (url.origin !== BASE) return '/'
  // Back to the login page would be a loop.
  if (url.pathname === '/login') return '/'
  return `${url.pathname}${url.search}${url.hash}`
}
