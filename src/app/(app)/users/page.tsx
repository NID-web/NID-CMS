import type { Metadata } from 'next'
import { UsersScreen } from './screen'

export const metadata: Metadata = { title: 'Users' }

export default function UsersPage() {
  return <UsersScreen />
}
