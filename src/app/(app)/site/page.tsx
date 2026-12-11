import type { Metadata } from 'next'
import { SiteScreen } from './screen'

export const metadata: Metadata = { title: 'Site' }

export default function SitePage() {
  return <SiteScreen />
}
