import { NextRequest } from 'next/server'
import { describe, expect, it } from 'vitest'
import { originConfig, rejectCrossOrigin as reject, type OriginConfig } from './csrf'

// As `next dev` hands requests over: the URL always names the host the
// server was started with, while Host says which one the browser used.
const url = 'http://localhost:3001/api/auth/login'
const request = (
  method: string,
  origin?: string,
  headers: Record<string, string> = { host: 'localhost:3001' },
) => new NextRequest(url, { method, headers: { ...headers, ...(origin ? { origin } : {}) } })

const development: OriginConfig = { production: false, appOrigin: null }
const production: OriginConfig = { production: true, appOrigin: 'https://admin.nid.edu' }

describe('rejectCrossOrigin in development', () => {
  const rejectCrossOrigin = (req: NextRequest) => reject(req, development)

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

describe('rejectCrossOrigin in production', () => {
  const proxied = { host: 'internal:3001', 'x-forwarded-host': 'admin.nid.edu' }

  it('lets a request from APP_URL through', () => {
    expect(reject(request('POST', 'https://admin.nid.edu', proxied), production)).toBeNull()
  })

  it('ignores Host and X-Forwarded-Host: only APP_URL counts', () => {
    const spoofed = { host: 'evil.example', 'x-forwarded-host': 'evil.example' }
    expect(reject(request('POST', 'https://evil.example', spoofed), production)?.status).toBe(403)
    expect(reject(request('POST', 'http://admin.nid.edu', proxied), production)?.status).toBe(403)
    expect(reject(request('POST', undefined, proxied), production)?.status).toBe(403)
  })

  it('refuses every mutation when APP_URL is missing, instead of trusting headers', () => {
    const unset = { production: true, appOrigin: null }
    const res = reject(request('POST', 'https://admin.nid.edu', proxied), unset)
    expect(res?.status).toBe(500)
    expect(reject(request('GET', undefined, proxied), unset)).toBeNull()
  })
})

describe('originConfig', () => {
  it('reads APP_URL as an origin, only in production', () => {
    expect(originConfig({ NODE_ENV: 'production', APP_URL: 'https://admin.nid.edu/' })).toEqual({
      production: true,
      appOrigin: 'https://admin.nid.edu',
    })
    expect(originConfig({ NODE_ENV: 'development' }).production).toBe(false)
    expect(originConfig({ NODE_ENV: 'production', APP_URL: 'admin.nid.edu' }).appOrigin).toBeNull()
  })
})
