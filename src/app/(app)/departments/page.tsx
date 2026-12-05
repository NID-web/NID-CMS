import type { Metadata } from 'next'
import { DepartmentsScreen } from './screen'

export const metadata: Metadata = { title: 'Departments' }

export default function DepartmentsPage() {
  return <DepartmentsScreen />
}
