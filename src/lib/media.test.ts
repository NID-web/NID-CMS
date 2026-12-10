import { describe, expect, it } from 'vitest'
import {
  acceptAttribute,
  changedFields,
  checkMediaFields,
  formatBytes,
  mediaStateToSearch,
  mediaTypeOf,
  parseMediaState,
  toMediaQuery,
} from './media'

describe('mediaTypeOf', () => {
  it('reads the browser’s type, then the extension when there is none', () => {
    expect(mediaTypeOf({ name: 'a.jpg', type: 'image/jpeg' })).toBe('IMAGE')
    expect(mediaTypeOf({ name: 'a.mp4', type: 'video/mp4' })).toBe('VIDEO')
    expect(mediaTypeOf({ name: 'a.pdf', type: '' })).toBe('DOCUMENT')
    expect(mediaTypeOf({ name: 'a.mov', type: 'video/quicktime' })).toBeNull()
    expect(mediaTypeOf({ name: 'a.svg', type: 'image/svg+xml' })).toBeNull()
  })
})

describe('acceptAttribute', () => {
  it('lists only the formats a field takes', () => {
    expect(acceptAttribute('documents')).toBe('application/pdf')
    expect(acceptAttribute('visual')).toBe('image/jpeg,image/png,image/webp,image/gif,video/mp4')
    expect(acceptAttribute(null)).toContain('application/pdf')
  })
})

describe('checkMediaFields', () => {
  const empty = { altText: '', title: '', caption: '', credit: '' }
  it('needs alt text for images and videos and a title for documents', () => {
    expect(Object.keys(checkMediaFields('IMAGE', empty))).toEqual(['altText'])
    expect(Object.keys(checkMediaFields('VIDEO', empty))).toEqual(['altText'])
    expect(Object.keys(checkMediaFields('DOCUMENT', empty))).toEqual(['title'])
    expect(checkMediaFields('IMAGE', { ...empty, altText: 'A kiln' })).toEqual({})
  })
})

describe('changedFields', () => {
  it('sends only what changed, with an empty string to clear', () => {
    const media = { altText: 'A kiln', title: null, caption: 'Old', credit: null }
    expect(
      changedFields(media, { altText: 'A kiln ', title: '', caption: '', credit: 'Photo: NID' }),
    ).toEqual({ caption: '', credit: 'Photo: NID' })
  })
})

describe('formatBytes', () => {
  it('rounds to what people read', () => {
    expect(formatBytes(512)).toBe('512 B')
    expect(formatBytes(845_213)).toBe('825 KB')
    expect(formatBytes(5 * 1024 * 1024)).toBe('5 MB')
    expect(formatBytes(4.25 * 1024 * 1024)).toBe('4.3 MB')
  })
})

describe('the library’s URL state', () => {
  it('round-trips search, type and page, and ignores nonsense', () => {
    const state = parseMediaState(new URLSearchParams('search=kiln&type=VIDEO&page=3'))
    expect(state).toEqual({ search: 'kiln', type: 'VIDEO', page: 3 })
    expect(mediaStateToSearch(state)).toBe('?search=kiln&type=VIDEO&page=3')
    expect(parseMediaState(new URLSearchParams('type=AUDIO&page=-1'))).toEqual({
      search: '',
      type: '',
      page: 1,
    })
    expect(mediaStateToSearch({ search: ' ', type: '', page: 1 })).toBe('')
  })

  it('builds GET /cms/media’s query', () => {
    expect(toMediaQuery({ search: ' kiln ', type: 'IMAGE', page: 2 })).toEqual({
      search: 'kiln',
      type: 'IMAGE',
      page: 2,
      limit: 24,
    })
  })
})
