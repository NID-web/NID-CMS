import type { Metadata } from 'next'
import { ContentItemScreen } from './screen'

export const metadata: Metadata = { title: 'Edit content' }

export default async function ContentItemPage(props: PageProps<'/content/[type]/[id]'>) {
  const { type, id } = await props.params
  return <ContentItemScreen type={type} id={id} />
}
