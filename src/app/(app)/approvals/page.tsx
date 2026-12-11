import type { Metadata } from 'next'
import { Suspense } from 'react'
import { Loading } from '@/components/ui'
import { ApprovalsScreen } from './screen'

export const metadata: Metadata = { title: 'Approvals' }

export default function ApprovalsPage() {
  // The screen reads its tab and page from the URL (useSearchParams).
  return (
    <Suspense fallback={<Loading />}>
      <ApprovalsScreen />
    </Suspense>
  )
}
