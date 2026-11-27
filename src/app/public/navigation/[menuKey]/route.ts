import { error, json } from '@/wire/http'
import { pageNavigation } from '@/wire/read'

export const dynamic = 'force-dynamic'

export async function GET(_req: Request, { params }: { params: Promise<{ menuKey: string }> }) {
  const { menuKey } = await params
  if (menuKey !== 'header' && menuKey !== 'footer') return error(404, `Menu "${menuKey}" not found`)
  return json((await pageNavigation())[menuKey])
}
