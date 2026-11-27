import config from '@payload-config'
import { REST_GET } from '@payloadcms/next/routes'

// Payload serves uploaded files at /api/media/file/{name} for GET only; a HEAD
// gets 404. x-website checks every linked file with a HEAD and drops the ones
// that fail (withServedFiles, its getPage.ts), so a locally served CMS lost
// every PDF and hero from a LIVE build. This route is more specific than
// Payload's catch-all ../[...slug], so it takes these URLs: GET is Payload's
// own handler, HEAD is that GET without the body.
//
// Deployed, files are served from Vercel Blob URLs (payload.config.ts), which
// answer HEAD themselves; this matters for local storage only.
const rest = REST_GET(config)
type Ctx = { params: Promise<{ filename: string }> }

export async function GET(req: Request, { params }: Ctx) {
  const { filename } = await params
  return rest(req, { params: Promise.resolve({ slug: ['media', 'file', filename] }) })
}

export async function HEAD(req: Request, ctx: Ctx) {
  const res = await GET(new Request(req.url, { method: 'GET', headers: req.headers }), ctx)
  return new Response(null, { status: res.status, headers: res.headers })
}
