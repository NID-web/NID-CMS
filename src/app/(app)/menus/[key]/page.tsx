import type { Metadata } from 'next'
import { MenuScreen } from './screen'

export const metadata: Metadata = { title: 'Menus' }

export default async function MenuPage(props: PageProps<'/menus/[key]'>) {
  const { key } = await props.params
  return <MenuScreen menuKey={key} />
}
