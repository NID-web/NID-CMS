import { redirect } from 'next/navigation'

// The header is the menu people edit most; the footer is one tab away.
export default function MenusPage() {
  redirect('/menus/header')
}
