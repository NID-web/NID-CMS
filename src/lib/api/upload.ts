// POST /cms/media from the browser, with progress. fetch can't report how much
// of a request body has been sent, so this one call uses XMLHttpRequest. It
// still goes to this app's proxy, never the backend (CLAUDE.md), and through
// api.send, so it refreshes and retries like every other call.

import { api, ApiError, bodyMessage } from './client'
import type { Media } from '@/lib/media'

export const UPLOAD_PATH = '/api/backend/cms/media'

// A 413 the backend didn't write: the host in front of this app's server
// refused the body before it got here (Vercel's limit is 4.5 MB by default,
// docs/DEPLOYMENT.md).
const TOO_LARGE_FOR_SERVER =
  'This file is too large for the CMS server to pass on. Try a smaller file.'

/** One attempt: resolves with the response, whatever its status. */
function sendWithProgress(
  url: string,
  body: FormData,
  onProgress: (fraction: number) => void,
  signal?: AbortSignal,
): Promise<Response> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new DOMException('Cancelled.', 'AbortError'))
    const xhr = new XMLHttpRequest()
    const abort = () => xhr.abort()
    signal?.addEventListener('abort', abort, { once: true })
    const done = () => signal?.removeEventListener('abort', abort)

    xhr.open('POST', url)
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) onProgress(event.loaded / event.total)
    }
    xhr.onload = () => {
      done()
      const noBody = xhr.status === 204 || xhr.status === 304
      resolve(
        new Response(noBody ? null : xhr.responseText, {
          status: xhr.status,
          statusText: xhr.statusText,
          headers: { 'content-type': xhr.getResponseHeader('content-type') ?? 'text/plain' },
        }),
      )
    }
    xhr.onerror = () => {
      done()
      reject(new TypeError('The upload could not be sent.'))
    }
    xhr.onabort = () => {
      done()
      reject(new DOMException('Cancelled.', 'AbortError'))
    }
    xhr.send(body)
  })
}

/**
 * Uploads one file (media-storage-implementation.md §7). Resolves with the new
 * media item; rejects with an ApiError carrying the backend's message, a
 * NetworkError, or an AbortError when `signal` cancels it.
 */
export async function uploadMedia(
  body: FormData,
  options: { onProgress?: (fraction: number) => void; signal?: AbortSignal } = {},
): Promise<Media> {
  const onProgress = options.onProgress ?? (() => {})
  const res = await api.send(() => {
    // A retry after a refresh starts the bar again.
    onProgress(0)
    return sendWithProgress(UPLOAD_PATH, body, onProgress, options.signal)
  })
  const text = await res.text()
  let parsed: unknown = text || undefined
  try {
    parsed = text ? JSON.parse(text) : undefined
  } catch {
    // Not JSON: a proxy's or host's own error page.
  }
  if (res.ok) return parsed as Media
  const message = bodyMessage(parsed)
  const isJson = parsed !== undefined && typeof parsed === 'object'
  if (res.status === 413 && !isJson) {
    throw new ApiError(413, TOO_LARGE_FOR_SERVER, parsed)
  }
  throw new ApiError(res.status, (isJson && message) || res.statusText || 'Upload failed.', parsed)
}
