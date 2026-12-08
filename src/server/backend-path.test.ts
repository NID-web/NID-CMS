import { NextRequest } from 'next/server'
import { describe, expect, it } from 'vitest'
import { GET, POST } from '@/app/api/backend/[...path]/route'
import { backendPath } from './backend-path'

describe('backendPath', () => {
  it('allows /cms paths', () => {
    expect(backendPath(['cms', 'roles'])).toBe('/cms/roles')
    expect(backendPath(['cms', 'users', '12', 'roles'])).toBe('/cms/users/12/roles')
  })

  it.each([
    [['auth', 'me']],
    [['auth', 'refresh']],
    [['public', 'pages']],
    [['cms']],
    [['CMS', 'roles']],
    [[]],
  ])('refuses %j', (segments) => {
    expect(backendPath(segments)).toBeNull()
  })

  it('refuses segments that would climb out of /cms', () => {
    expect(backendPath(['cms', '..', 'auth', 'refresh'])).toBeNull()
    expect(backendPath(['cms', '.', 'roles'])).toBeNull()
    expect(backendPath(['cms', 'a/../../auth', 'me'])).toBeNull()
    expect(backendPath(['cms', '..\\auth'])).toBeNull()
    expect(backendPath(['cms', '', 'roles'])).toBeNull()
  })

  it('keeps each segment one segment', () => {
    expect(backendPath(['cms', 'users', 'a?b#c'])).toBe('/cms/users/a%3Fb%23c')
  })
})

describe('the /api/backend proxy', () => {
  const call = (
    handler: typeof GET,
    path: string[],
    init: RequestInit & { cookie?: string } = {},
  ) => {
    const headers = new Headers(init.headers)
    headers.set('origin', 'http://localhost:3001')
    if (init.cookie) headers.set('cookie', init.cookie)
    const request = new NextRequest(`http://localhost:3001/api/backend/${path.join('/')}`, {
      method: init.method ?? 'GET',
      headers,
    })
    return handler(request, { params: Promise.resolve({ path }) })
  }

  it('answers 404 for a path outside /cms, without calling the backend', async () => {
    const res = await call(GET, ['auth', 'me'], { cookie: 'nid_at=token' })
    expect(res.status).toBe(404)
  })

  it('answers 401 when there is no access token, without calling the backend', async () => {
    const res = await call(GET, ['cms', 'roles'])
    expect(res.status).toBe(401)
  })

  it('refuses a cross-origin mutation before anything else', async () => {
    const request = new NextRequest('http://localhost:3001/api/backend/cms/roles', {
      method: 'POST',
      headers: { origin: 'https://evil.example', cookie: 'nid_at=token' },
    })
    const res = await POST(request, { params: Promise.resolve({ path: ['cms', 'roles'] }) })
    expect(res.status).toBe(403)
  })
})
