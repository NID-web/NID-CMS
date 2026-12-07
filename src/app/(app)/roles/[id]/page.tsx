import type { Metadata } from 'next'
import { RoleScreen } from './screen'

export const metadata: Metadata = { title: 'Role' }

export default async function RolePage(props: PageProps<'/roles/[id]'>) {
  const { id } = await props.params
  return <RoleScreen id={id} />
}
