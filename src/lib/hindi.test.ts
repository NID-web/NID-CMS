import { describe, expect, it } from 'vitest'
import { fixture } from '@/test/fixtures/content'
import type { Item } from './content-form'
import { englishChanges, versionAtHindiSave } from './hindi'

// cms-guide.md §11.1 point 6: which English texts changed since the Hindi.

type Summary = Parameters<typeof versionAtHindiSave>[0][number]
const version = (number: number, createdAt: string, source: Summary['source'] = 'SAVE') => ({
  number,
  source,
  title: 'A page',
  createdAt,
})

describe('versionAtHindiSave', () => {
  const versions = [
    version(4, '2026-12-11T10:00:00.000Z'),
    version(3, '2026-12-11T09:00:00.120Z'),
    version(2, '2026-12-10T08:00:00.000Z'),
    version(1, '2026-12-10T08:00:00.000Z', 'BEFORE_CMS'),
  ]

  it('the version kept by the save that wrote the Hindi, a moment after it', () => {
    expect(versionAtHindiSave(versions, '2026-12-11T09:00:00.000Z')).toBe(3)
  })

  it('the newest version from before, for Hindi saved between versions', () => {
    expect(versionAtHindiSave(versions, '2026-12-11T09:30:00.000Z')).toBe(3)
  })

  it('BEFORE_CMS for Hindi from before the first CMS save (imported)', () => {
    expect(versionAtHindiSave(versions, '2026-12-01T00:00:00.000Z')).toBe(1)
  })

  it('none when the kept versions are all newer, or there is no Hindi', () => {
    expect(versionAtHindiSave(versions.slice(0, 3), '2026-12-01T00:00:00.000Z')).toBeNull()
    expect(versionAtHindiSave(versions, null)).toBeNull()
  })
})

describe('englishChanges', () => {
  const { item, form } = fixture('programme-bachelor-of-design')

  it('none for the same page, and none for Hindi, images or dates', () => {
    expect(englishChanges(item, item, form)).toEqual([])
    const hindiOnly: Item = {
      ...item,
      titleHi: 'डिज़ाइन स्नातक',
      fields: { ...item.fields, durationHi: '4 वर्ष' },
      facts: item.facts.map((f) => ({ ...f, labelHi: 'हिन्दी' })),
      thumbnail: null,
      publishedAt: '2027-01-01T00:00:00.000Z',
    }
    expect(englishChanges(item, hindiOnly, form)).toEqual([])
  })

  it('names each English text that changed as the editor names it', () => {
    const now: Item = {
      ...item,
      title: `${item.title}, revised`,
      fields: { ...item.fields, duration: '5 years', programmeType: 'PG' },
      facts: item.facts.map((f, i) => (i === 0 ? { ...f, value: 'Five years' } : f)),
      sections: item.sections.map((s, i) => (i === 0 ? { ...s, title: 'A new title' } : s)),
      seo: { ...(item.seo ?? { isIndexed: true, isFollowed: true }), metaTitle: 'New' },
    }
    expect(englishChanges(item, now, form)).toEqual([
      'Title',
      'Duration',
      'Section 1 (A new title)',
      'Facts',
      'SEO: meta title',
    ])
  })

  it('a section added or removed is "Sections"', () => {
    const now = { ...item, sections: item.sections.slice(1) }
    expect(englishChanges(item, now, form)).toEqual(['Sections'])
  })
})
