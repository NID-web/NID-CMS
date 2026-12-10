import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { PickerPlayground } from './playground'

export const metadata: Metadata = { title: 'Media picker (dev)' }

// Development only: a place to open <MediaPicker> until the item editor uses
// it (BUILD-PROMPTS-PHASE2.md prompts 9–10), for the Playwright specs and
// hand tests. A production build shows the not-found page here instead.
// Delete it once the editor's media fields cover the same ground.
export default function MediaPickerPage() {
  if (process.env.NODE_ENV === 'production') notFound()
  return <PickerPlayground />
}
