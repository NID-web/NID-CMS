import { describe, expect, it } from 'vitest'
import { ApiError } from '@/lib/api/client'
import { checkNewPassword, isWrongCurrentPassword } from './passwords'

describe('checkNewPassword', () => {
  it('accepts 8 to 72 characters that match', () => {
    expect(checkNewPassword('a'.repeat(8), 'a'.repeat(8))).toEqual({})
    expect(checkNewPassword('a'.repeat(72), 'a'.repeat(72))).toEqual({})
  })

  it('refuses a length outside 8–72', () => {
    expect(checkNewPassword('a'.repeat(7), 'a'.repeat(7)).newPassword).toBeDefined()
    expect(checkNewPassword('a'.repeat(73), 'a'.repeat(73)).newPassword).toBeDefined()
  })

  it('refuses a confirmation that differs', () => {
    expect(checkNewPassword('correct horse', 'correct house')).toEqual({
      confirm: "The passwords don't match.",
    })
  })
})

describe('isWrongCurrentPassword', () => {
  const backend400 = (message: unknown) =>
    new ApiError(400, String(message), { statusCode: 400, error: 'Bad Request', message })

  it("is AuthService's 400 with a single message", () => {
    expect(isWrongCurrentPassword(backend400('Current password is incorrect'))).toBe(true)
  })

  it("is not the ValidationPipe's 400 with a list of messages", () => {
    expect(
      isWrongCurrentPassword(
        backend400(['newPassword must be longer than or equal to 8 characters']),
      ),
    ).toBe(false)
    expect(
      isWrongCurrentPassword(
        backend400(['newPassword must be shorter than or equal to 72 characters']),
      ),
    ).toBe(false)
  })

  it('is not a 401, which now only means the login expired', () => {
    expect(
      isWrongCurrentPassword(new ApiError(401, 'Unauthorized', { message: 'Unauthorized' })),
    ).toBe(false)
  })
})
