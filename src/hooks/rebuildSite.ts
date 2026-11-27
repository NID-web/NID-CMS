import type { CollectionAfterChangeHook, CollectionAfterDeleteHook, GlobalAfterChangeHook } from 'payload'
import { after } from 'next/server'
import { isLegacyImport } from '@/content/validation'

// x-website is static: it reads this CMS at build time, so a publish only
// reaches the site when the site rebuilds. Each publish (or unpublish, or a
// change to a site-wide record) calls x-website's Vercel deploy hook.
//
// Not debounced yet: a burst of publishes queues a build each. A build reads
// the CMS after it starts, so the last one queued carries every edit; the
// earlier ones are wasted minutes, not wrong pages. Debouncing needs state
// that outlives a serverless invocation (a queued job), which is the next step
// once the publishing volume is known.

const hookUrl = () => process.env.SITE_DEPLOY_HOOK_URL?.trim() || null

function requestRebuild(reason: string) {
  const url = hookUrl()
  if (!url) return
  const send = async () => {
    try {
      const res = await fetch(url, { method: 'POST' })
      if (!res.ok) console.error(`[rebuild] deploy hook answered HTTP ${res.status} (${reason})`)
      else console.info(`[rebuild] requested: ${reason}`)
    } catch (err) {
      console.error(`[rebuild] deploy hook failed (${reason}):`, err)
    }
  }
  // After the response, so the editor's save is not held up by Vercel; and
  // after the transaction commits, so the build cannot read the old row.
  try {
    after(send)
  } catch {
    // Outside a request (the importer, a script): no rebuild. The importer
    // finishes with one explicit rebuild instead of one per document.
  }
}

export const rebuildSiteAfterChange: CollectionAfterChangeHook = ({ doc, previousDoc, req, collection }) => {
  if (isLegacyImport(req)) return doc
  const versioned = Boolean(collection.versions?.drafts)
  const live = doc._status === 'published' || previousDoc?._status === 'published'
  if (!versioned || live) requestRebuild(`${collection.slug} ${doc.slug ?? doc.id}`)
  return doc
}

export const rebuildSiteAfterDelete: CollectionAfterDeleteHook = ({ doc, req, collection }) => {
  if (isLegacyImport(req)) return doc
  if (!collection.versions?.drafts || doc._status === 'published') {
    requestRebuild(`deleted ${collection.slug} ${doc.slug ?? doc.id}`)
  }
  return doc
}

export const rebuildSiteAfterGlobalChange: GlobalAfterChangeHook = ({ doc, req, global }) => {
  if (!isLegacyImport(req)) requestRebuild(`global ${global.slug}`)
  return doc
}
