// Real responses from the local backend (backend 1de1b77, the migrated
// content, re-read 11 Dec 2026; `hindi` trimmed to 9cead7d's shape, which
// dropped the out-of-date flag): GET /cms/content-items/{id} and the type's
// GET /cms/content-types/{key}/form. Chosen to cover every part of the save:
// two programmes (links, facts, a CURATED section, a bulleted list, Hindi), a person (positions,
// disciplines, a bio in paragraphs), an event (a schedule), two static pages
// (a slider, contacts, LINK blocks, DYNAMIC and CURATED sections, Hindi), a
// research centre with no row of its own fields (fields: null) and a news item.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { FormDefinition, Item } from '@/lib/content-form'

const DIR = join(process.cwd(), 'src/test/fixtures/content')
const read = <T>(name: string): T => JSON.parse(readFileSync(join(DIR, name), 'utf8')) as T

export const FIXTURES = [
  'programme-bachelor-of-design',
  'programme-doctorate',
  'person-yaatra-khan',
  'event-incubation-centre-inauguration',
  'static-knowledge-management-centre',
  'static-news-events',
  'research_center-handloom',
  'news-phd-admissions-2027',
] as const

export type FixtureName = (typeof FIXTURES)[number]

export function fixture(name: FixtureName): { item: Item; form: FormDefinition } {
  const item = read<Item>(`item-${name}.json`)
  return { item, form: read<FormDefinition>(`form-${item.contentType.key}.json`) }
}
