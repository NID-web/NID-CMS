import fs from 'node:fs/promises'
import path from 'node:path'

// Reading the legacy CMS (nidapi.smartdiner.co): every GET throttled under its
// 100-requests-a-minute limit, 429s waited out, and every response kept in
// .legacy-cache/ so a re-run, and the parity check, read from disk instead.
// Delete the folder to read the live CMS again (the final import before the
// switch-over must).

export const LEGACY = (process.env.LEGACY_CMS_URL || 'https://nidapi.smartdiner.co').replace(/\/+$/, '')
export const CACHE_DIR = path.resolve(process.cwd(), '.legacy-cache')

const GAP_MS = 700 // ~85 a minute: under the limit with room for the site's own builds
let last = 0

const cacheFile = (p: string) => path.join(CACHE_DIR, encodeURIComponent(p) + '.json')

export async function legacyGet<T>(p: `/${string}`, { allow404 = false } = {}): Promise<T | null> {
  const file = cacheFile(p)
  try {
    return JSON.parse(await fs.readFile(file, 'utf8')) as T
  } catch {
    // not cached yet
  }
  for (let attempt = 1; attempt <= 5; attempt++) {
    const wait = last + GAP_MS - Date.now()
    if (wait > 0) await new Promise((r) => setTimeout(r, wait))
    last = Date.now()
    const res = await fetch(LEGACY + p, { headers: { Accept: 'application/json' } })
    if (res.status === 429) {
      const after = Number(res.headers.get('retry-after') ?? 2 ** attempt)
      await new Promise((r) => setTimeout(r, after * 1000))
      continue
    }
    if (res.status === 404 && allow404) return null
    if (!res.ok) throw new Error(`legacy GET ${p}: HTTP ${res.status}`)
    const body = await res.json()
    await fs.mkdir(CACHE_DIR, { recursive: true })
    await fs.writeFile(file, JSON.stringify(body))
    return body as T
  }
  throw new Error(`legacy GET ${p}: still rate-limited after 5 attempts`)
}

/** Every path read so far, for the parity check. */
export async function cachedPaths(): Promise<string[]> {
  const files = await fs.readdir(CACHE_DIR).catch(() => [])
  return files.filter((f) => f.endsWith('.json')).map((f) => decodeURIComponent(f.slice(0, -5)))
}

export async function legacyFile(url: string): Promise<{ data: Buffer; mimetype: string }> {
  const file = path.join(CACHE_DIR, 'files', encodeURIComponent(url))
  // A 404 is remembered too: the legacy server has lost about a quarter of
  // its files (106 of 402 on 27 Nov 2026), and asking again costs a minute.
  if (await fs.stat(file + '.404').catch(() => null)) throw new Error(`legacy file ${url}: HTTP 404 (cached)`)
  try {
    const data = await fs.readFile(file)
    return { data, mimetype: (await fs.readFile(file + '.type', 'utf8')).trim() }
  } catch {
    // not cached yet
  }
  const wait = last + GAP_MS - Date.now()
  if (wait > 0) await new Promise((r) => setTimeout(r, wait))
  last = Date.now()
  const res = await fetch(url)
  if (res.status === 404) {
    await fs.mkdir(path.dirname(file), { recursive: true })
    await fs.writeFile(file + '.404', '')
  }
  if (!res.ok) throw new Error(`legacy file ${url}: HTTP ${res.status}`)
  const data = Buffer.from(await res.arrayBuffer())
  const mimetype = res.headers.get('content-type')?.split(';')[0] ?? 'application/octet-stream'
  await fs.mkdir(path.dirname(file), { recursive: true })
  await fs.writeFile(file, data)
  await fs.writeFile(file + '.type', mimetype)
  return { data, mimetype }
}
