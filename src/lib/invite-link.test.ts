import { describe, expect, it } from 'vitest'
import { inviteLinkUrl } from './invite-link'

describe('inviteLinkUrl', () => {
  it('uses the backend’s url when it has one', () => {
    expect(
      inviteLinkUrl(
        { url: 'https://admin.nid.edu/set-password#token=abc', token: 'abc' },
        'http://localhost:3001',
      ),
    ).toBe('https://admin.nid.edu/set-password#token=abc')
  })

  it('builds the link from this app’s origin when url is null', () => {
    expect(inviteLinkUrl({ url: null, token: 'abc123' }, 'http://localhost:3001')).toBe(
      'http://localhost:3001/set-password#token=abc123',
    )
  })

  it('ignores any path on the origin', () => {
    expect(inviteLinkUrl({ url: null, token: 't' }, 'https://admin.nid.edu/')).toBe(
      'https://admin.nid.edu/set-password#token=t',
    )
  })

  it('encodes a token that isn’t URL-safe', () => {
    const url = inviteLinkUrl({ url: null, token: 'a+b/c=&d' }, 'http://localhost:3001')
    expect(new URLSearchParams(new URL(url).hash.slice(1)).get('token')).toBe('a+b/c=&d')
  })

  it('treats an empty url like a missing one', () => {
    expect(inviteLinkUrl({ url: '', token: 'x' }, 'http://localhost:3001')).toBe(
      'http://localhost:3001/set-password#token=x',
    )
  })
})
