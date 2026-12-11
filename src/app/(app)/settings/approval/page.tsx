import type { Metadata } from 'next'
import { ApprovalSettingScreen } from './screen'

export const metadata: Metadata = { title: 'Approval' }

export default function ApprovalSettingPage() {
  return <ApprovalSettingScreen />
}
