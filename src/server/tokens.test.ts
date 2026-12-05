import { describe, expect, it } from 'vitest'
import { accessTokenExpiry, jwtExpiry, parseDuration, refreshTokenExpiry } from './tokens'

const NOW = 1_800_000_000_000
const jwt = (payload: object) =>
  ['e30', Buffer.from(JSON.stringify(payload)).toString('base64url'), 'sig'].join('.')

describe('parseDuration', () => {
  it.each([
    ['15m', 900_000],
    ['900s', 900_000],
    ['900', 900_000],
    ['1h', 3_600_000],
    ['7d', 604_800_000],
  ])('%s → %d ms', (value, ms) => {
    expect(parseDuration(value)).toBe(ms)
  })

  it('rejects nonsense', () => {
    expect(parseDuration('soon')).toBeNull()
  })
})

describe('accessTokenExpiry', () => {
  it("uses the JWT's exp", () => {
    const exp = NOW / 1000 + 600
    expect(jwtExpiry(jwt({ exp }))).toBe(exp * 1000)
    expect(accessTokenExpiry(jwt({ exp }), '15m', NOW)).toBe(exp * 1000)
  })

  it('falls back to accessTokenExpiresIn for a token it cannot read', () => {
    expect(accessTokenExpiry('opaque', '15m', NOW)).toBe(NOW + 900_000)
    expect(accessTokenExpiry(jwt({ sub: 1 }), '10m', NOW)).toBe(NOW + 600_000)
  })

  it('falls back when exp is already past (clock skew)', () => {
    expect(accessTokenExpiry(jwt({ exp: NOW / 1000 - 5 }), '15m', NOW)).toBe(NOW + 900_000)
  })
})

describe('refreshTokenExpiry', () => {
  it("uses the JWT's exp", () => {
    const exp = NOW / 1000 + 3 * 86_400
    expect(refreshTokenExpiry(jwt({ exp }), NOW)).toBe(exp * 1000)
  })

  it('falls back to 7 days for a token without a readable exp', () => {
    expect(refreshTokenExpiry('opaque', NOW)).toBe(NOW + 7 * 86_400_000)
    expect(refreshTokenExpiry(jwt({ exp: NOW / 1000 - 5 }), NOW)).toBe(NOW + 7 * 86_400_000)
  })
})
