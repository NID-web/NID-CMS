import { describe, expect, it } from 'vitest'
import {
  changeListState,
  EMPTY_LIST_STATE,
  isFiltered,
  listStateToSearch,
  parseListState,
  toListQuery,
  type ContentListState,
} from './content-list'

const parse = (search: string) => parseListState(new URLSearchParams(search))

describe('parseListState', () => {
  it('gives the defaults for a plain URL', () => {
    expect(parse('')).toEqual(EMPTY_LIST_STATE)
  })

  it('reads every filter', () => {
    expect(
      parse(
        'search=design&status=PUBLISHED&department=3&featured=true&sort=title:asc&page=2&limit=48&deleted=true',
      ),
    ).toEqual({
      search: 'design',
      status: 'PUBLISHED',
      departmentId: 3,
      featured: true,
      sort: 'title:asc',
      page: 2,
      limit: 48,
      deleted: true,
    })
    expect(parse('featured=false').featured).toBe(false)
  })

  it('ignores values the API would refuse', () => {
    expect(
      parse('status=LIVE&department=web&featured=yes&sort=slug:asc&page=0&limit=500&deleted=1'),
    ).toEqual(EMPTY_LIST_STATE)
    expect(parse('page=-2&limit=3.5').page).toBe(1)
    expect(parse('page=1e3').page).toBe(1)
    // The status the backend dropped (1de1b77) is unknown like any other.
    expect(parse('status=ARCHIVED').status).toBe('')
  })
})

describe('listStateToSearch', () => {
  it('leaves the defaults out', () => {
    expect(listStateToSearch(EMPTY_LIST_STATE)).toBe('')
    expect(listStateToSearch({ ...EMPTY_LIST_STATE, search: '   ' })).toBe('')
  })

  it('round-trips through parseListState', () => {
    const state: ContentListState = {
      search: 'b.des & m.des',
      status: 'DRAFT',
      departmentId: 7,
      featured: false,
      sort: 'publishedAt:desc',
      page: 3,
      limit: 100,
      deleted: true,
    }
    const search = listStateToSearch(state)
    expect(search.startsWith('?')).toBe(true)
    expect(parse(search.slice(1))).toEqual(state)
  })
})

describe('changeListState', () => {
  const onPage3 = { ...EMPTY_LIST_STATE, page: 3 }

  it('goes back to page 1 when the filter changes', () => {
    expect(changeListState(onPage3, { status: 'PUBLISHED' })).toEqual({
      ...EMPTY_LIST_STATE,
      status: 'PUBLISHED',
    })
    expect(changeListState(onPage3, { deleted: true }).page).toBe(1)
  })

  it('keeps the filter when only the page changes', () => {
    const filtered = { ...onPage3, search: 'news' }
    expect(changeListState(filtered, { page: 4 })).toEqual({ ...filtered, page: 4 })
  })
})

describe('isFiltered', () => {
  it('counts what narrows the list, not sort or page', () => {
    expect(isFiltered(EMPTY_LIST_STATE)).toBe(false)
    expect(isFiltered({ ...EMPTY_LIST_STATE, sort: 'title:asc', page: 2, deleted: true })).toBe(
      false,
    )
    expect(isFiltered({ ...EMPTY_LIST_STATE, featured: false })).toBe(true)
    expect(isFiltered({ ...EMPTY_LIST_STATE, search: '  ' })).toBe(false)
  })
})

describe('toListQuery', () => {
  it('sends only what is set, search trimmed', () => {
    expect(toListQuery('news', EMPTY_LIST_STATE)).toEqual({
      type: 'news',
      sort: 'updatedAt:desc',
      page: 1,
      limit: 24,
    })
    expect(
      toListQuery('event', {
        ...EMPTY_LIST_STATE,
        search: '  convocation ',
        status: 'UNPUBLISHED',
        departmentId: 2,
        featured: false,
        deleted: true,
      }),
    ).toEqual({
      type: 'event',
      sort: 'updatedAt:desc',
      page: 1,
      limit: 24,
      search: 'convocation',
      status: 'UNPUBLISHED',
      departmentId: 2,
      isFeatured: false,
      deleted: true,
    })
  })
})
