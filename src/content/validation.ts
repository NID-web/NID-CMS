import type { PayloadRequest } from 'payload'

// The CMS-side rules of NID-CONTEXT §8.5 that fit the wire model. Not
// enforced here, because the wire model has no field for them yet:
// `groupBy` on rail/mosaic (the front end groups by its own page config) and
// "faculty with no discipline" (people carry no role field).

/** Set by scripts/import-legacy.ts. Legacy content predates these rules (an
 *  image with no alt, `our-themes` with no sections), and refusing it would
 *  drop live pages from the site. Editors' saves are always checked. */
export const isLegacyImport = (req: PayloadRequest) => req.context?.legacyImport === true

/** The same set x-website refuses (ARROW_CHARS, content-model.ts:302). Arrows
 *  are icons in their own slot; in a label a screen reader reads them aloud. */
export const ARROW_CHARS = /[→←↑↓➔➜⟶⟵»«›‹]/u

export const arrowMessage = (label: string) =>
  `"${label}" contains an arrow. Arrows are drawn by the site as icons; remove it from the label.`

/** NID-CONTEXT §8.2: the news mosaic leads with at most three featured items. */
export const MAX_FEATURED_NEWS = 3
