import { NextRequest } from 'next/server'
import { describe, expect, it } from 'vitest'
import { rejectCrossOrigin } from './csrf'

// As `next dev` hands requests over: the URL always names the host the
// server was started with, while Host says which one the browser used.
const url = 'http://localhost:3001/api/auth/login'
const request = (
  method: string,
  origin?: string,
  headers: Record<string, string> = { host: 'localhost:3001' },
) => new NextRequest(url, { method, headers: { ...headers, ...(origin ? { origin } : {}) } })

describe('rejectCrossOrigin', () => {
  it('lets a same-origin mutation through', () => {
    expect(rejectCrossOrigin(request('POST', 'http://localhost:3001'))).toBeNull()
  })

  it.each(['POST', 'PATCH', 'PUT', 'DELETE'])('refuses a %s from another origin', (method) => {
    expect(rejectCrossOrigin(request(method, 'https://evil.example'))?.status).toBe(403)
  })

  it('refuses a mutation without an Origin header', () => {
    expect(rejectCrossOrigin(request('POST'))?.status).toBe(403)
  })

  it('refuses a look-alike origin', () => {
    expect(rejectCrossOrigin(request('POST', 'http://localhost:3001.evil.example'))?.status).toBe(
      403,
    )
    expect(rejectCrossOrigin(request('POST', 'https://localhost:3001'))?.status).toBe(403)
    expect(rejectCrossOrigin(request('POST', 'http://localhost:3002'))?.status).toBe(403)
    expect(rejectCrossOrigin(request('POST', 'null'))?.status).toBe(403)
  })

  it('compares with the host the browser used, not the one the server started on', () => {
    const on127 = { host: '127.0.0.1:3001' }
    expect(rejectCrossOrigin(request('POST', 'http://127.0.0.1:3001', on127))).toBeNull()
    expect(rejectCrossOrigin(request('POST', 'http://localhost:3001', on127))?.status).toBe(403)
  })

  it('uses the forwarded host and scheme behind a proxy', () => {
    const proxied = {
      host: 'internal:3001',
      'x-forwarded-host': 'admin.nid.edu',
      'x-forwarded-proto': 'https',
    }
    expect(rejectCrossOrigin(request('POST', 'https://admin.nid.edu', proxied))).toBeNull()
    expect(rejectCrossOrigin(request('POST', 'http://admin.nid.edu', proxied))?.status).toBe(403)
    expect(rejectCrossOrigin(request('POST', 'http://internal:3001', proxied))?.status).toBe(403)
  })

  it('refuses when there is no host to compare with', () => {
    expect(rejectCrossOrigin(request('POST', 'http://localhost:3001', {}))?.status).toBe(403)
  })

  it('leaves reads alone', () => {
    expect(rejectCrossOrigin(request('GET'))).toBeNull()
    expect(rejectCrossOrigin(request('GET', 'https://evil.example'))).toBeNull()
  })
})
