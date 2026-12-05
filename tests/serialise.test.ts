import { describe, expect, it } from 'vitest'
import { inlineHTMLToLexical, lexicalToInlineHTML } from '@/content/richtext'
import { ARROW_CHARS } from '@/content/validation'
import { docWireId, mediaWireId, NEW_DOC_ID_OFFSET, rowWireId } from '@/wire/ids'
import { cardRef, detail, mediaRef, navItems } from '@/wire/serialise'

const ctx = { serverURL: 'https://cms.example' }

describe('wire ids', () => {
  it('keeps legacy ids and offsets new ones', () => {
    expect(docWireId({ id: 7, legacyId: 372 })).toBe(372)
    expect(docWireId({ id: 7, legacyId: null })).toBe(NEW_DOC_ID_OFFSET + 7)
    expect(mediaWireId({ id: 3, legacyId: 'cmu8sf4p0000184o2x4wxjmgk' })).toBe('cmu8sf4p0000184o2x4wxjmgk')
    expect(mediaWireId({ id: 3, legacyId: null })).toBe('media-3')
  })
  it('gives a row without a legacy id the same number every time', () => {
    const a = rowWireId({ id: '65f0c0ffee' })
    expect(a).toBe(rowWireId({ id: '65f0c0ffee' }))
    expect(a).toBeGreaterThan(NEW_DOC_ID_OFFSET * 1000)
  })
})

describe('mediaRef', () => {
  it('makes local URLs absolute and the focal point 0–1', () => {
    const m = mediaRef(
      { id: 1, url: '/api/media/file/a.jpg', alt: 'A courtyard', mimeType: 'image/jpeg', width: 800, height: 600, focalX: 25, focalY: 50 },
      ctx,
    )
    expect(m).toMatchObject({ id: 'media-1', url: 'https://cms.example/api/media/file/a.jpg', altText: 'A courtyard', widthPx: 800, focalPoint: { x: 0.25, y: 0.5 } })
  })
  it('sends nothing for an unpopulated relation', () => {
    expect(mediaRef(12, ctx)).toBeNull()
  })
})

describe('cardRef', () => {
  it('sends eventDates for events only', () => {
    const base = { id: 1, legacyId: 46, slug: 'drawing-dialogues', title: 'Drawing Dialogues', publishedAt: null }
    const event = cardRef(
      { ...base, contentType: 'event', detail_event: { schedules: [{ startDate: '2026-09-15T00:00:00.000Z', endDate: null, venue: 'Auditorium' }] } },
      ctx,
    )
    expect(event?.eventDates).toEqual([{ startDate: '2026-09-15T00:00:00.000Z', endDate: null, venue: 'Auditorium' }])
    expect(cardRef({ ...base, contentType: 'person' }, ctx)?.eventDates).toBeNull()
  })
})

describe('detail', () => {
  it('serialises a typed detail with its cards and keeps unknown legacy fields', () => {
    const d = detail(
      {
        id: 5,
        legacyId: 61,
        contentType: 'student_award',
        detail_student_award: { awardName: 'Gold', awardYear: null, recipient: { id: 9, legacyId: 372, slug: 'a-person', title: 'A Person', contentType: 'person' } },
        detailExtra: { somethingNew: 'kept' },
      },
      ctx,
    )
    expect(d).toMatchObject({ contentItemId: 61, awardName: 'Gold', awardYear: null, somethingNew: 'kept' })
    expect((d as { recipient: { id: number } }).recipient.id).toBe(372)
  })
  it('is null for a static page', () => {
    expect(detail({ id: 1, contentType: 'static' }, ctx)).toBeNull()
  })
})

describe('navItems', () => {
  it('numbers positions from 1 and nests children', () => {
    const items = navItems([{ id: 'x', legacyId: 2, label: 'About NID', slug: 'about-nid', children: [{ id: 'y', legacyId: 3, label: 'Charter', slug: 'charter', children: [] }] }])
    expect(items[0]).toMatchObject({ id: 2, orderIndex: 1, children: [{ id: 3, orderIndex: 1, slug: 'charter' }] })
  })
})

describe('arrow rule', () => {
  it('matches the set x-website refuses', () => {
    expect(ARROW_CHARS.test('Apply now →')).toBe(true)
    expect(ARROW_CHARS.test('About NID')).toBe(false)
  })
})

describe('TEXT round trip', () => {
  // The four forms the legacy CMS's 610 TEXT blocks take (27 Nov 2026).
  it.each([
    'Discipline Faculty, Product Design',
    '<strong>Metal and Plastic studio(MPS)</strong>',
    'KMC is providing the <strong><em>Inter Library Loan</em></strong> (arranging to borrow books),',
    '<strong>Shri Jai Prakash Shivahare, IAS</strong>, Joint Secretary, DPIIT, Ministry of Commerce & Industry',
    'Sujitha Nair\nAssistant Registrar (Students, Alumni & Industry Interface)',
  ])('gives back %j unchanged', (html) => {
    const { state, dropped } = inlineHTMLToLexical(html)
    expect(dropped).toEqual([])
    expect(lexicalToInlineHTML(state)).toBe(html)
  })
  it('separates paragraphs with a blank line, as the site splits them', () => {
    expect(lexicalToInlineHTML(inlineHTMLToLexical('<p>One</p><p>Two</p>').state)).toBe('One\n\nTwo')
  })
  it('keeps the words of a tag the site does not render and names it', () => {
    const { state, dropped } = inlineHTMLToLexical('See <a href="/x">the charter</a>')
    expect(dropped).toEqual(['a'])
    expect(lexicalToInlineHTML(state)).toBe('See the charter')
  })
  it('escapes angle brackets typed as text', () => {
    expect(lexicalToInlineHTML({ root: { children: [{ children: [{ type: 'text', text: 'a < b', format: 0 }] }] } })).toBe('a &lt; b')
  })
  it('is null for an empty editor', () => {
    expect(lexicalToInlineHTML({ root: { children: [{ type: 'paragraph', children: [] }] } })).toBeNull()
  })
})
