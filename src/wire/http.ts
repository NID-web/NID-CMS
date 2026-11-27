// Responses for the /public routes.
//
// No CDN caching, on purpose: a publish triggers an x-website build, and that
// build must read the row just published. A cached response would rebuild the
// site with the old content and report success.
const HEADERS = { 'Cache-Control': 'no-store', 'Content-Type': 'application/json; charset=utf-8' }

export const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: HEADERS })

/** The legacy API's error body (NestJS): `{ message, error, statusCode }`. */
export const error = (status: number, message: string | string[]) =>
  json({ message, error: status === 404 ? 'Not Found' : 'Bad Request', statusCode: status }, status)
