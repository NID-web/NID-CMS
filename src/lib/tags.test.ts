import { describe, expect, it } from 'vitest'
import {
  GROUP_KEY,
  isUsed,
  reorderedIds,
  suggestKey,
  suggestSlug,
  TAG_SLUG,
  usageFrom,
} from './tags'

describe('suggestions', () => {
  it('makes a slug from a tag name', () => {
    expect(suggestSlug('Pride of NID')).toBe('pride-of-nid')
    expect(suggestSlug('  Workshop Week — 2027! ')).toBe('workshop-week-2027')
    expect(suggestSlug('Café Résumé')).toBe('cafe-resume')
    expect(suggestSlug('!!!')).toBe('')
    expect(TAG_SLUG.test(suggestSlug('Faculty Stalwart'))).toBe(true)
  })

  it('makes a key from a group name', () => {
    expect(suggestKey('Person Recognition')).toBe('person_recognition')
    expect(suggestKey('test-group')).toBe('test_group')
    expect(GROUP_KEY.test(suggestKey('Event Category'))).toBe(true)
  })
})

describe('usage', () => {
  const page = {
    id: 1,
    slug: 'a',
    title: 'A',
    status: 'PUBLISHED' as const,
    contentTypeKey: 'person',
  }

  it('is used when a page has it or a list filters by it', () => {
    expect(isUsed({ pages: [], lists: [] })).toBe(false)
    expect(isUsed({ pages: [page], lists: [] })).toBe(true)
    expect(isUsed({ pages: [], lists: [{ ...page, sectionTitle: 'Alumni' }] })).toBe(true)
  })

  it('reads the usage a 409 carries', () => {
    expect(usageFrom({ message: 'x', usage: { pages: [page], lists: [] } })).toEqual({
      pages: [page],
      lists: [],
    })
    expect(usageFrom({ message: 'x' })).toBeNull()
    expect(usageFrom('nope')).toBeNull()
  })
})

describe('reorderedIds', () => {
  it('moves one id', () => {
    const tags = [1, 2, 3].map((id) => ({ id, name: `${id}`, slug: `${id}`, pageCount: 0 }))
    expect(reorderedIds(tags, 2, 0)).toEqual([3, 1, 2])
    expect(reorderedIds(tags, 0, 1)).toEqual([2, 1, 3])
  })
})
