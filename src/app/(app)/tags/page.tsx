import type { Metadata } from 'next'
import { TagsScreen } from './screen'

export const metadata: Metadata = { title: 'Tags' }

export default function TagsPage() {
  return <TagsScreen />
}
