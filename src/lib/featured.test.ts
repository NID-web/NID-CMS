import { describe, expect, it } from 'vitest'
import type { components } from '@/lib/api/schema'
import { featuredLimitMessage, liveFeatured } from './featured'

type ListItem = components['schemas']['CmsContentListItemDto']

const NOW = Date.parse('2026-12-11T12:00:00.000Z')

const row = (id: number, over: Partial<ListItem> = {}): ListItem => ({
  id,
  slug: `news-${id}`,
  title: `News ${id}`,
  status: 'PUBLISHED',
  isFeatured: true,
  updatedAt: '2026-12-01T00:00:00.000Z',
  canEdit: true,
  hasHindi: false,
  canDelete: true,
  ...over,
})

describe('liveFeatured', () => {
  it('counts what the website shows as featured, not the page being saved', () => {
    const items = [
      row(1),
      row(2),
      row(3, { status: 'DRAFT' }),
      row(4, { isFeatured: false }),
      row(5, { expiryAt: '2026-12-10T00:00:00.000Z' }),
      row(6, { expiryAt: '2027-01-01T00:00:00.000Z' }),
    ]
    expect(liveFeatured(items, 0, NOW)).toBe(3)
    expect(liveFeatured(items, 2, NOW)).toBe(2)
  })
})

describe('featuredLimitMessage', () => {
  it('news: a fourth is refused in the old CMS’s words', () => {
    expect(featuredLimitMessage('news', 'News', 2)).toBeNull()
    expect(featuredLimitMessage('news', 'News', 3)).toBe(
      '3 news items are already featured. Unfeature one first.',
    )
  })

  it('other types have no limit', () => {
    expect(featuredLimitMessage('event', 'Event', 10)).toBeNull()
  })
})
