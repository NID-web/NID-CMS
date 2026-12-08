/**
 * Turns the generic proxy's path segments into a backend path, or null if the
 * proxy must not forward it. Only the /cms admin APIs pass: /auth has its own
 * handlers (which manage the cookies) and nothing else is the CMS's business.
 *
 * Segments arrive URL-decoded, so an encoded "%2e%2e" shows up here as "..";
 * left in, `cms/../auth/refresh` would resolve to /auth/refresh at the backend.
 * Each segment is re-encoded so it stays one segment there.
 */
export function backendPath(segments: readonly string[]): string | null {
  if (segments.length < 2 || segments[0] !== 'cms') return null
  for (const segment of segments) {
    if (segment === '' || segment === '.' || segment === '..') return null
    if (segment.includes('/') || segment.includes('\\')) return null
  }
  return '/' + segments.map(encodeURIComponent).join('/')
}
