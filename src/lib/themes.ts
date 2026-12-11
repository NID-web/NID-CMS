// Themes (cms-guide.md §10.1 point 7, §10.2): name, description, 5 colours,
// 3 motifs, on or off. The form's state, its checks before sending, and the
// body POST and PUT take.

import type { components } from '@/lib/api/schema'

type Schemas = components['schemas']
export type Theme = Schemas['ThemeDto']
export type SaveTheme = Schemas['SaveThemeDto']
type MediaRef = Schemas['MediaRefDto']

export const COLOUR_KEYS = ['colour1', 'colour2', 'colour3', 'colour4', 'colour5'] as const
export const MOTIF_KEYS = ['motif1', 'motif2', 'motif3'] as const
export type ColourKey = (typeof COLOUR_KEYS)[number]
export type MotifKey = (typeof MOTIF_KEYS)[number]

/** §10.1 point 7: "A motif is a name … or an image from the media library." */
export type MotifState = { kind: 'name'; name: string } | { kind: 'image'; image: MediaRef | null }

export interface ThemeForm {
  name: string
  description: string
  isActive: boolean
  colours: Record<ColourKey, string>
  motifs: Record<MotifKey, MotifState>
}

// §10.1 point 7: "Colours must be #RRGGBB."
const COLOUR = /^#[0-9A-Fa-f]{6}$/
export const isColour = (value: string) => COLOUR.test(value)

/** What the browser's colour input can show: it takes only #rrggbb. */
export const pickerValue = (value: string) => (isColour(value) ? value.toLowerCase() : '#000000')

const BLANK_COLOUR = '#FFFFFF'

export function emptyThemeForm(): ThemeForm {
  return {
    name: '',
    description: '',
    isActive: true,
    colours: {
      colour1: BLANK_COLOUR,
      colour2: BLANK_COLOUR,
      colour3: BLANK_COLOUR,
      colour4: BLANK_COLOUR,
      colour5: BLANK_COLOUR,
    },
    motifs: {
      motif1: { kind: 'name', name: '' },
      motif2: { kind: 'name', name: '' },
      motif3: { kind: 'name', name: '' },
    },
  }
}

export function themeForm(theme: Theme): ThemeForm {
  const motif = (m: Theme[MotifKey]): MotifState =>
    m.image ? { kind: 'image', image: m.image } : { kind: 'name', name: m.name ?? '' }
  return {
    name: theme.name,
    description: theme.description ?? '',
    isActive: theme.isActive,
    colours: {
      colour1: theme.colour1,
      colour2: theme.colour2,
      colour3: theme.colour3,
      colour4: theme.colour4,
      colour5: theme.colour5,
    },
    motifs: {
      motif1: motif(theme.motif1),
      motif2: motif(theme.motif2),
      motif3: motif(theme.motif3),
    },
  }
}

/**
 * The body for POST and PUT. Colours go in capitals, as the backend stores
 * them (§10.2), so a theme saved unchanged sends what it loaded.
 */
export function saveTheme(form: ThemeForm): SaveTheme {
  const motif = (m: MotifState): SaveTheme[MotifKey] =>
    m.kind === 'name' ? { name: m.name.trim() } : m.image ? { mediaId: m.image.id } : {}
  return {
    name: form.name.trim(),
    description: form.description.trim() || null,
    isActive: form.isActive,
    colour1: form.colours.colour1.toUpperCase(),
    colour2: form.colours.colour2.toUpperCase(),
    colour3: form.colours.colour3.toUpperCase(),
    colour4: form.colours.colour4.toUpperCase(),
    colour5: form.colours.colour5.toUpperCase(),
    motif1: motif(form.motifs.motif1),
    motif2: motif(form.motifs.motif2),
    motif3: motif(form.motifs.motif3),
  }
}

/** A theme as it is, with only on/off changed: the list's switch (PUT replaces the theme). */
export const withActive = (theme: Theme, isActive: boolean): SaveTheme =>
  saveTheme({ ...themeForm(theme), isActive })

export type ThemeErrors = Partial<Record<'name' | ColourKey | MotifKey, string>>

/** The checks worth making before sending (§10.2). The backend makes them again. */
export function checkTheme(form: ThemeForm): ThemeErrors {
  const errors: ThemeErrors = {}
  if (!form.name.trim()) errors.name = 'Required'
  else if (form.name.trim().length > 100) errors.name = 'At most 100 characters'
  for (const key of COLOUR_KEYS) {
    if (!isColour(form.colours[key].trim())) errors[key] = 'A colour like #005A61'
  }
  for (const key of MOTIF_KEYS) {
    const m = form.motifs[key]
    if (m.kind === 'name' && !m.name.trim()) errors[key] = 'Give the artwork’s name'
    if (m.kind === 'image' && !m.image) errors[key] = 'Choose an image'
  }
  return errors
}

export const hasThemeErrors = (errors: ThemeErrors) => Object.keys(errors).length > 0
