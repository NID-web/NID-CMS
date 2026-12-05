import type { Metadata } from 'next'
import { UserScreen } from './screen'

export const metadata: Metadata = { title: 'User' }

export default async function UserPage(props: PageProps<'/users/[id]'>) {
  const { id } = await props.params
  return <UserScreen id={id} />
}
