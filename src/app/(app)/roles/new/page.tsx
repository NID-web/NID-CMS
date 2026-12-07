import type { Metadata } from 'next'
import { NewRoleScreen } from './screen'

export const metadata: Metadata = { title: 'New role' }

export default function NewRolePage() {
  return <NewRoleScreen />
}
