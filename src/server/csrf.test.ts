import { NextRequest } from 'next/server'
import { describe, expect, it } from 'vitest'
import { rejectCrossOrigin } from './csrf'

const url = 'http://localhost:3001/api/auth/login'
const request = (method: string, origin?: string) =>
  new NextRequest(url, { method, headers: origin ? { origin } : {} })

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
    expect(rejectCrossOrigin(request('POST', 'null'))?.status).toBe(403)
  })

  it('leaves reads alone', () => {
    expect(rejectCrossOrigin(request('GET'))).toBeNull()
    expect(rejectCrossOrigin(request('GET', 'https://evil.example'))).toBeNull()
  })
})
