// "Hindi may be out of date" (cms-guide.md §11.1 point 6): the page knows only
// *that* its English changed after its Hindi. Which English texts changed
// comes from comparing the page now with the version kept when the Hindi was
// last saved. Pure functions, tested in hindi.test.ts.

import type { components } from '@/lib/api/schema'
import type { FormDefinition, Item } from '@/lib/content-form'

type VersionSummary = components['schemas']['CmsContentVersionSummaryDto']

// A save writes the page and its version in one go, but not at the same
// millisecond: the version may be stamped a little after hindiTextUpdatedAt.
const SAME_SAVE_MS = 5_000

/**
 * The version that holds the English as it was when the Hindi was last saved:
 * the newest one kept from then or before. BEFORE_CMS is the page before its
 * first CMS save (cms-guide.md §9.1 point 2), so it stands for any earlier
 * time, such as Hindi imported before anyone edited the page. Null when the
 * versions kept (the last 5) are all newer.
 */
export function versionAtHindiSave(
  versions: readonly VersionSummary[],
  hindiTextUpdatedAt: string | null | undefined,
): number | null {
  if (!hindiTextUpdatedAt) return null
  const then = Date.parse(hindiTextUpdatedAt) + SAME_SAVE_MS
  const newestFirst = [...versions].sort((a, b) => b.number - a.number)
  const match = newestFirst.find(
    (v) => v.source === 'BEFORE_CMS' || Date.parse(v.createdAt) <= then,
  )
  return match?.number ?? null
}

// The English texts that have a Hindi partner (§11.1 point 2, §11.4), by what
// the editor calls them. Links are free-form in Swagger (PHASE2-NOTES §4.2):
// people rows carry roleLabel, positions rows title (§11.3 "Links").
interface Row {
  [key: string]: unknown
}

const SEO_TEXTS = [
  ['metaTitle', 'Meta title'],
  ['metaDescription', 'Meta description'],
  ['keywords', 'Keywords'],
  ['ogTitle', 'Link preview title'],
  ['ogDescription', 'Link preview description'],
] as const

const same = (a: unknown, b: unknown) => (a ?? null) === (b ?? null)
const rows = (value: unknown): Row[] => (Array.isArray(value) ? (value as Row[]) : [])
const sameRows = (a: unknown, b: unknown, keys: readonly string[]) => {
  const x = rows(a)
  const y = rows(b)
  return x.length === y.length && x.every((row, i) => keys.every((k) => same(row[k], y[i][k])))
}

/**
 * The English texts that differ between `then` (a version's page) and `now`,
 * named as the editor names them. Hindi, images, links and dates aren't
 * compared: only words a Hindi editor has to translate again.
 */
export function englishChanges(then: Item, now: Item, form: FormDefinition): string[] {
  const out: string[] = []
  if (!same(then.title, now.title)) out.push('Title')
  if (!same(then.summary, now.summary)) out.push('Summary')

  for (const def of form.fields) {
    if (def.hindi && !same(then.fields?.[def.name], now.fields?.[def.name])) out.push(def.label)
  }

  for (const def of form.links) {
    if (!def.editable) continue
    const key = def.kind === 'people' ? 'roleLabel' : def.kind === 'positions' ? 'title' : null
    if (key && !sameRows(then.links?.[def.name], now.links?.[def.name], [key])) out.push(def.label)
  }

  const sections = now.sections.length === then.sections.length ? now.sections : null
  if (!sections) out.push('Sections')
  else {
    sections.forEach((section, i) => {
      const before = then.sections[i]
      const blocks = (s: typeof section) =>
        s.blocks.filter((b) => b.blockType === 'TEXT' || b.blockType === 'LINK')
      const changed =
        !same(before.title, section.title) || !sameRows(blocks(before), blocks(section), ['text'])
      if (changed) out.push(`Section ${i + 1}${section.title ? ` (${section.title})` : ''}`)
    })
  }

  if (!sameRows(then.facts, now.facts, ['label', 'value'])) out.push('Facts')
  if (!sameRows(then.contacts, now.contacts, ['label', 'personName'])) out.push('Contacts')

  for (const [key, label] of SEO_TEXTS) {
    if (!same(then.seo?.[key], now.seo?.[key])) out.push(`SEO: ${label.toLowerCase()}`)
  }
  return out
}
