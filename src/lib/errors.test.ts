import { describe, expect, it } from 'vitest'
import {
  ApiError,
  ForbiddenError,
  NetworkError,
  PasswordChangeRequiredError,
  SessionExpiredError,
} from '@/lib/api/client'
import { describeError } from './errors'

describe('describeError', () => {
  it('says nothing while the client is leaving for /login or /change-password', () => {
    expect(describeError(new SessionExpiredError())).toBeNull()
    expect(describeError(new PasswordChangeRequiredError('Forbidden resource'))).toBeNull()
  })

  it('says "You don\'t have permission", with the backend\'s reason when it gave one', () => {
    expect(describeError(new ForbiddenError('x', { message: 'Forbidden resource' }))).toBe(
      "You don't have permission to do that.",
    )
    expect(
      describeError(new ForbiddenError('x', { message: 'Only a Super Admin can do this' })),
    ).toBe("You don't have permission: Only a Super Admin can do this")
  })

  it('explains server and network failures in plain words', () => {
    expect(describeError(new NetworkError(new TypeError('fetch failed')))).toMatch(/connection/)
    expect(describeError(new ApiError(502, 'Bad Gateway'))).toMatch(/could not be reached/)
    expect(describeError(new ApiError(500, 'Internal Server Error'))).toMatch(/server/)
    expect(describeError(new ApiError(429, 'Too Many Requests'))).toMatch(/Too many requests/)
  })

  it("passes other refusals on in the backend's words", () => {
    expect(describeError(new ApiError(409, 'That email is already in use'))).toBe(
      'That email is already in use',
    )
  })
})
