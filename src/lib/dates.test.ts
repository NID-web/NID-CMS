import { describe, expect, it } from 'vitest'
import { formatRelative } from './dates'

const NOW = Date.parse('2026-12-06T12:00:00.000Z')
const ago = (seconds: number) => new Date(NOW - seconds * 1000).toISOString()

describe('formatRelative', () => {
  it('reads like a person would say it', () => {
    expect(formatRelative(ago(20), NOW)).toBe('just now')
    expect(formatRelative(ago(5 * 60), NOW)).toBe('5 minutes ago')
    expect(formatRelative(ago(3 * 3600), NOW)).toBe('3 hours ago')
    expect(formatRelative(ago(26 * 3600), NOW)).toBe('yesterday')
    expect(formatRelative(ago(10 * 24 * 3600), NOW)).toBe('last week')
    expect(formatRelative(ago(400 * 24 * 3600), NOW)).toBe('last year')
  })
})
