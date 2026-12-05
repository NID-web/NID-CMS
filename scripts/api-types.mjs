// Regenerates src/lib/api/schema.d.ts from the backend's Swagger, so the CMS's
// types are the backend's own and never a hand-written copy (CLAUDE.md).
// NID_API_URL comes from .env (loaded by the npm script), as it does for the app.
import { execFileSync } from 'node:child_process'

const base = (process.env.NID_API_URL || 'https://nidapi.smartdiner.co').replace(/\/+$/, '')
const source = `${base}/api/docs-json`

console.log(`Generating src/lib/api/schema.d.ts from ${source}`)
execFileSync('openapi-typescript', [source, '--output', 'src/lib/api/schema.d.ts'], {
  stdio: 'inherit',
})
