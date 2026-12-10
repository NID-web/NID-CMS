import type { Metadata } from 'next'
import { Suspense } from 'react'
import { Loading } from '@/components/ui'
import { MediaScreen } from './screen'

export const metadata: Metadata = { title: 'Media' }

export default function MediaPage() {
  // The screen reads its search, type, page and open file from the URL.
  return (
    <Suspense fallback={<Loading />}>
      <MediaScreen />
    </Suspense>
  )
}
