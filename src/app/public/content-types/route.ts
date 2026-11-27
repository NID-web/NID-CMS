import { CONTENT_TYPES } from '@/content/types'
import { json } from '@/wire/http'

export const dynamic = 'force-static'

export function GET() {
  return json(CONTENT_TYPES)
}
