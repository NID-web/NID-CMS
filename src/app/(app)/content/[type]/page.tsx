import type { Metadata } from 'next'
import { Suspense } from 'react'
import { Loading } from '@/components/ui'
import { ContentListScreen } from './screen'

export const metadata: Metadata = { title: 'Content' }

export default async function ContentListPage(props: PageProps<'/content/[type]'>) {
  const { type } = await props.params
  // The screen reads its filters from the URL (useSearchParams).
  return (
    <Suspense fallback={<Loading />}>
      <ContentListScreen type={type} />
    </Suspense>
  )
}
