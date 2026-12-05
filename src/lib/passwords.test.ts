import { describe, expect, it } from 'vitest'
import { checkNewPassword } from './passwords'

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
