import { describe, expect, it } from 'vitest'
import { safeNextPath } from './next-path'

describe('safeNextPath', () => {
  it('keeps a path on this app, with its query and hash', () => {
    expect(safeNextPath('/users?page=2#top')).toBe('/users?page=2#top')
    expect(safeNextPath('/roles')).toBe('/roles')
  })

  it.each([
    [undefined],
    [null],
    [''],
    ['users'],
    ['https://evil.example/'],
    ['//evil.example'],
    ['/\\evil.example'],
    ['/\t/evil.example'],
    ['javascript:alert(1)'],
  ])('sends %j to /', (next) => {
    expect(safeNextPath(next)).toBe('/')
  })

  it('never goes back to the login page', () => {
    expect(safeNextPath('/login?next=/users')).toBe('/')
  })
})
