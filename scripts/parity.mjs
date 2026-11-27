// Compares this CMS's /public responses with the legacy CMS's, field for field.
// The legacy side is what the importer read (.legacy-cache/), so run
// `npm run import:legacy` first; the new side is a running server:
//
//   npm run parity                       # against http://localhost:3000
//   npm run parity -- https://cms.example # against a deployment
//   npm run parity -- --all               # every difference, not the first 8
//
// Differences that are deliberate are normalised away, and listed here so a
// new one is a decision, not a surprise:
//   - media `url`: files move to this CMS's own host (x-website derives its
//     image allowlist from the URLs the API sends, so it follows)
//   - `orderIndex` values on sections, blocks and menu items: the position is
//     the order now; the legacy values had gaps and ties. Order itself is still
//     compared, because arrays are compared in order.
//   - a media reference whose file the legacy server itself 404s (listed by
//     the importer in .legacy-cache/missing-files.list): it arrives as null, or
//     is left out of a list (an IMAGE block with no file included), because
//     there was no file to copy
//   - fields only this CMS sends (media credit, widthPx, heightPx,
//     focalPoint): reported as additions, never as failures.
// Exit code 1 when anything else differs.
import fs from 'node:fs/promises'
import path from 'node:path'

const args = process.argv.slice(2)
const all = args.includes('--all')
const base = (args.find((a) => !a.startsWith('--')) || 'http://localhost:3000').replace(/\/+$/, '')
const cacheDir = path.resolve('.legacy-cache')
const ADDED_OK = new Set(['credit', 'widthPx', 'heightPx', 'focalPoint'])
const missing = new Set(
  (await fs.readFile(path.join(cacheDir, 'missing-files.list'), 'utf8').catch(() => '')).split('\n').filter(Boolean),
)
const isMissingMedia = (x) => x && typeof x === 'object' && typeof x.mimeType === 'string' && missing.has(x.id)

const files = (await fs.readdir(cacheDir).catch(() => [])).filter((f) => f.endsWith('.json'))
if (!files.length) {
  console.error('No .legacy-cache/: run `npm run import:legacy` first.')
  process.exit(2)
}

function normalise(v) {
  if (isMissingMedia(v)) return null
  if (Array.isArray(v))
    return v
      .filter((x) => !isMissingMedia(x) && !(x?.blockType === 'IMAGE' && isMissingMedia(x.media)))
      .map((x) => normalise(x))
  if (v && typeof v === 'object') {
    const out = {}
    const isMedia = typeof v.mimeType === 'string' && 'url' in v
    for (const [k, x] of Object.entries(v)) {
      if (isMedia && k === 'url') continue
      if (k === 'orderIndex' && ('blockType' in v || 'children' in v || 'structuredMode' in v)) continue
      out[k] = normalise(x)
    }
    return out
  }
  return v
}

function diff(a, b, at, out) {
  if (!all && out.length > 200) return
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b)) return out.push(`${at}: ${JSON.stringify(a)?.slice(0, 80)} → ${JSON.stringify(b)?.slice(0, 80)}`)
    if (a.length !== b.length) out.push(`${at}: ${a.length} items → ${b.length}`)
    for (let i = 0; i < Math.min(a.length, b.length); i++) diff(a[i], b[i], `${at}[${i}]`, out)
    return
  }
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
      if (!(k in b)) out.push(`${at}.${k}: missing`)
      else if (!(k in a)) {
        if (!ADDED_OK.has(k)) out.push(`${at}.${k}: added (${JSON.stringify(b[k])?.slice(0, 60)})`)
      } else diff(a[k], b[k], `${at}.${k}`, out)
    }
    return
  }
  if (a !== b) out.push(`${at}: ${JSON.stringify(a)?.slice(0, 80)} → ${JSON.stringify(b)?.slice(0, 80)}`)
}

let failed = 0
const summary = []
for (const f of files.sort()) {
  const p = decodeURIComponent(f.slice(0, -5))
  const legacy = JSON.parse(await fs.readFile(path.join(cacheDir, f), 'utf8'))
  let res
  try {
    res = await fetch(base + p, { headers: { Accept: 'application/json' } })
  } catch (err) {
    console.error(`Cannot reach ${base}: ${err.message}`)
    process.exit(2)
  }
  const body = res.ok ? await res.json() : null
  const out = []
  if (!res.ok) out.push(`HTTP ${res.status}`)
  else diff(normalise(legacy), normalise(body), '', out)
  if (out.length) {
    failed++
    summary.push(`✗ ${p} (${out.length}${out.length > 200 ? '+' : ''})\n    ${out.slice(0, all ? undefined : 8).join('\n    ')}`)
  }
}
console.log(summary.join('\n'))
console.log(`\n${files.length - failed} of ${files.length} responses match ${base}`)
process.exit(failed ? 1 : 0)
