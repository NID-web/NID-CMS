import { describe, expect, it } from 'vitest'
import { keyed } from './keys'
import { checkContacts, parseSetting, saveContacts, settingDraft } from './site-settings'

describe('settings by type', () => {
  it('shows each type in its input', () => {
    expect(settingDraft({ valueType: 'STRING', value: ' | NID' })).toBe(' | NID')
    expect(settingDraft({ valueType: 'NUMBER', value: 12 })).toBe('12')
    expect(settingDraft({ valueType: 'BOOLEAN', value: true })).toBe(true)
    expect(settingDraft({ valueType: 'JSON', value: { a: [1] } })).toBe(
      '{\n  "a": [\n    1\n  ]\n}',
    )
  })

  it('reads the input back as the type, or says why not', () => {
    expect(parseSetting('STRING', ' | NID')).toEqual({ value: ' | NID' })
    expect(parseSetting('NUMBER', '12.5')).toEqual({ value: 12.5 })
    expect(parseSetting('NUMBER', 'twelve')).toEqual({ error: 'Must be a number' })
    expect(parseSetting('NUMBER', ' ')).toEqual({ error: 'Must be a number' })
    expect(parseSetting('BOOLEAN', false)).toEqual({ value: false })
    expect(parseSetting('JSON', '[1, 2]')).toEqual({ value: [1, 2] })
    expect(parseSetting('JSON', '"text"')).toEqual({
      error: 'Must be a JSON object { … } or list [ … ]',
    })
    expect(parseSetting('JSON', '{"a": }')).toMatchObject({
      error: expect.stringMatching(/^Not valid JSON/),
    })
  })
})

describe('sitewide contacts', () => {
  const row = (over = {}) =>
    keyed({
      label: 'Admissions',
      labelHi: null,
      type: 'EMAIL' as const,
      value: 'adm@nid.edu',
      ...over,
    })

  it('sends every row with its Hindi label, trimmed', () => {
    expect(
      saveContacts([row({ label: ' Admissions ', labelHi: 'प्रवेश' }), row({ labelHi: ' ' })]),
    ).toEqual({
      items: [
        { label: 'Admissions', labelHi: 'प्रवेश', type: 'EMAIL', value: 'adm@nid.edu' },
        { label: 'Admissions', labelHi: null, type: 'EMAIL', value: 'adm@nid.edu' },
      ],
    })
  })

  it('checks emails, not phone numbers', () => {
    expect(
      checkContacts([
        row({ value: 'not an email' }),
        row({ type: 'PHONE', value: '+91 79 2662 9500 / 2662 9600' }),
        row({ label: '', value: '' }),
      ]),
    ).toEqual({
      '0.value': 'Must be an email address',
      '2.label': 'Required',
      '2.value': 'Required',
    })
  })
})
