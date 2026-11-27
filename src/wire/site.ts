import { docWireId } from './ids'
import type { ThemeDto } from './dto'
import type { Theme } from '@/payload-types'

export const themeDto = (t: Theme): ThemeDto => ({
  id: docWireId(t),
  name: t.name,
  isActive: Boolean(t.isActive),
  description: t.description ?? null,
  colour1: t.colour1,
  colour2: t.colour2,
  colour3: t.colour3,
  colour4: t.colour4,
  colour5: t.colour5,
  motif1: t.motif1,
  motif2: t.motif2,
  motif3: t.motif3,
})
