// The item list's filters, sort and page, kept in the URL so a link or a
// reload shows the same list. The values are the ones GET /cms/content-items
// accepts (cms-guide.md §6); anything else in a hand-edited URL is ignored.

import type { components, operations } from '@/lib/api/schema'

export type ContentListItem = components['schemas']['CmsContentListItemDto']
export type ContentStatus = ContentListItem['status']
type ListQuery = operations['CmsContentController_listItems']['parameters']['query']
export type ContentSort = NonNullable<ListQuery['sort']>

export interface ContentListState {
  search: string
  status: ContentStatus | ''
  departmentId: number | ''
  featured: boolean | ''
  sort: ContentSort
  page: number
  limit: number
  /** The Deleted tab (cms-guide.md §8.1). */
  deleted: boolean
}

// §6: "sort: updatedAt:desc (default)", "page / limit (default 24, max 100)".
export const DEFAULT_SORT: ContentSort = 'updatedAt:desc'
export const DEFAULT_LIMIT = 24
export const LIMITS = [24, 48, 100] as const

export const SORT_LABEL: Record<ContentSort, string> = {
  'updatedAt:desc': 'Recently changed',
  'title:asc': 'Title A–Z',
  'publishedAt:desc': 'Newest published',
  'orderIndex:asc': 'Display order',
}

// ARCHIVED is in the API's enum, but no CMS action sets it (cms-guide.md §8),
// so it isn't offered as a filter. A row that has it still gets a label.
export const STATUS_LABEL: Record<ContentStatus, string> = {
  DRAFT: 'Draft',
  PUBLISHED: 'Published',
  UNPUBLISHED: 'Unpublished',
  ARCHIVED: 'Archived',
}
export const STATUS_FILTERS: readonly ContentStatus[] = ['DRAFT', 'PUBLISHED', 'UNPUBLISHED']

export const EMPTY_LIST_STATE: ContentListState = {
  search: '',
  status: '',
  departmentId: '',
  featured: '',
  sort: DEFAULT_SORT,
  page: 1,
  limit: DEFAULT_LIMIT,
  deleted: false,
}

interface ParamsLike {
  get(name: string): string | null
}

function positiveInt(value: string | null): number | null {
  if (value === null || !/^\d+$/.test(value)) return null
  const n = Number(value)
  return Number.isSafeInteger(n) && n > 0 ? n : null
}

function oneOf<T extends string>(value: string | null, allowed: readonly T[]): T | null {
  return allowed.includes(value as T) ? (value as T) : null
}

export function parseListState(params: ParamsLike): ContentListState {
  const featured = params.get('featured')
  const limit = positiveInt(params.get('limit'))
  return {
    search: params.get('search') ?? '',
    status: oneOf(params.get('status'), STATUS_FILTERS) ?? '',
    departmentId: positiveInt(params.get('department')) ?? '',
    featured: featured === 'true' ? true : featured === 'false' ? false : '',
    sort: oneOf(params.get('sort'), Object.keys(SORT_LABEL) as ContentSort[]) ?? DEFAULT_SORT,
    page: positiveInt(params.get('page')) ?? 1,
    limit: limit && limit <= 100 ? limit : DEFAULT_LIMIT,
    deleted: params.get('deleted') === 'true',
  }
}

/** The query string for a state, defaults left out so plain links stay plain. */
export function listStateToSearch(state: ContentListState): string {
  const params = new URLSearchParams()
  if (state.deleted) params.set('deleted', 'true')
  if (state.search.trim()) params.set('search', state.search)
  if (state.status) params.set('status', state.status)
  if (state.departmentId !== '') params.set('department', String(state.departmentId))
  if (state.featured !== '') params.set('featured', String(state.featured))
  if (state.sort !== DEFAULT_SORT) params.set('sort', state.sort)
  if (state.page > 1) params.set('page', String(state.page))
  if (state.limit !== DEFAULT_LIMIT) params.set('limit', String(state.limit))
  const search = params.toString()
  return search ? `?${search}` : ''
}

/**
 * The state after a change. Anything but a page change goes back to page 1:
 * page 4 of the old filter means nothing for the new one.
 */
export function changeListState(
  state: ContentListState,
  change: Partial<ContentListState>,
): ContentListState {
  const next = { ...state, ...change }
  if (!('page' in change)) next.page = 1
  return next
}

/** Whether anything narrows the list, so an empty one says "no matches", not "none yet". */
export function isFiltered(state: ContentListState): boolean {
  return (
    state.search.trim() !== '' ||
    state.status !== '' ||
    state.departmentId !== '' ||
    state.featured !== ''
  )
}

/** GET /cms/content-items's query for a type and state. */
export function toListQuery(type: string, state: ContentListState): ListQuery {
  const query: ListQuery = { type, sort: state.sort, page: state.page, limit: state.limit }
  const search = state.search.trim()
  if (search) query.search = search
  if (state.status) query.status = state.status
  if (state.departmentId !== '') query.departmentId = state.departmentId
  if (state.featured !== '') query.isFeatured = state.featured
  if (state.deleted) query.deleted = true
  return query
}
