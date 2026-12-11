import type { Metadata } from 'next'
import { ApprovalScreen } from './screen'

export const metadata: Metadata = { title: 'Approval' }

export default async function ApprovalPage(props: PageProps<'/approvals/[id]'>) {
  const { id } = await props.params
  return <ApprovalScreen id={id} />
}
