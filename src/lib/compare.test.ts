import { describe, expect, it } from 'vitest'
import { fixture } from '@/test/fixtures/content'
import { differs, isPartChanged, otherChanges, pageParts } from './compare'

const { form } = fixture('news-phd-admissions-2027')
const parts = pageParts(form)
const part = (key: string) => parts.find((p) => p.key === key)!

describe('pageParts', () => {
  it('has the common parts, the type’s fields and its editable links', () => {
    const keys = parts.map((p) => p.key)
    expect(keys.slice(0, 2)).toEqual(['title', 'summary'])
    expect(keys).toContain('fields.body')
    expect(keys.at(-1)).toBe('seo')
    const programme = pageParts(fixture('programme-bachelor-of-design').form).map((p) => p.key)
    expect(programme).toContain('links.disciplines')
  })

  it('calls the summary what the edit screen calls it', () => {
    const label = (p: typeof parts) => p.find((x) => x.key === 'summary')?.label
    expect(label(parts)).toBe('Summary')
    expect(label(pageParts(fixture('person-yaatra-khan').form))).toBe('Role shown on website')
  })
})

describe('isPartChanged (§9.3 changedParts / changedFromNow)', () => {
  it('matches a part by its name, its Hindi, a path inside it or a whole around it', () => {
    expect(isPartChanged(part('title'), ['title'])).toBe(true)
    expect(isPartChanged(part('title'), ['titleHi'])).toBe(true)
    expect(isPartChanged(part('title'), ['summary'])).toBe(false)
    expect(isPartChanged(part('sections'), ['sections[2].title'])).toBe(true)
    expect(isPartChanged(part('fields.body'), ['fields'])).toBe(true)
    expect(isPartChanged(part('fields.body'), ['fields.bodyHi'])).toBe(true)
    expect(isPartChanged(part('thumbnail'), ['thumbnailMediaId'])).toBe(true)
    expect(isPartChanged(part('tags'), ['tagIds'])).toBe(true)
    // "title" isn't inside "titleHi" or the other way round by prefix alone.
    expect(isPartChanged({ paths: ['summary'] }, ['summaryHi'])).toBe(false)
  })

  it('lists the names no row shows', () => {
    expect(otherChanges(parts, ['title', 'slug', 'fields.body'])).toEqual(['slug'])
  })
})

describe('differs', () => {
  it('ignores ids and order numbers', () => {
    expect(differs({ id: 1, orderIndex: 0, title: 'A' }, { id: 0, title: 'A' })).toBe(false)
    expect(differs({ title: 'A' }, { title: 'B' })).toBe(true)
    expect(differs({ text: null }, { text: undefined })).toBe(false)
  })
})
