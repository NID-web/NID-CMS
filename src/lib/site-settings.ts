// Site settings and sitewide contacts (cms-guide.md §10.1 point 6, §10.2).

import type { components } from '@/lib/api/schema'
import { keyed, type Keyed } from '@/lib/keys'

type Schemas = components['schemas']
export type SiteSetting = Schemas['CmsSiteSettingDto']
export type SettingValue = SiteSetting['value']
export type ContactDetail = Schemas['CmsContactDetailDto']
export type SaveContactDetails = Schemas['SaveContactDetailsDto']

export const VALUE_TYPE_LABEL: Record<SiteSetting['valueType'], string> = {
  STRING: 'Text',
  NUMBER: 'Number',
  BOOLEAN: 'True or false',
  JSON: 'JSON',
}

// The backend's limit for a text setting (cms-settings.service.ts).
const MAX_TEXT = 2000

/** The value as its input holds it: text for all but true/false. */
export function settingDraft(setting: Pick<SiteSetting, 'valueType' | 'value'>): string | boolean {
  switch (setting.valueType) {
    case 'BOOLEAN':
      return setting.value === true
    case 'JSON':
      return JSON.stringify(setting.value, null, 2)
    default:
      return String(setting.value ?? '')
  }
}

/**
 * The input's value as the setting's type, or why it isn't one (§10.2: "Checked
 * against the setting's type"). JSON must be an object or a list, as the API takes.
 */
export function parseSetting(
  valueType: SiteSetting['valueType'],
  draft: string | boolean,
): { value: SettingValue } | { error: string } {
  if (valueType === 'BOOLEAN') return { value: draft === true }
  const text = String(draft)
  if (valueType === 'STRING') {
    return text.length > MAX_TEXT ? { error: `At most ${MAX_TEXT} characters` } : { value: text }
  }
  if (valueType === 'NUMBER') {
    const n = Number(text)
    return text.trim() === '' || !Number.isFinite(n) ? { error: 'Must be a number' } : { value: n }
  }
  try {
    const parsed: unknown = JSON.parse(text)
    if (parsed === null || typeof parsed !== 'object') {
      return { error: 'Must be a JSON object { … } or list [ … ]' }
    }
    return { value: parsed as SettingValue }
  } catch (e) {
    return {
      error: `Not valid JSON: ${e instanceof Error ? e.message : 'check the brackets and quotes'}`,
    }
  }
}

/** One sitewide contact in the editor. */
export type ContactRow = Keyed<{
  label: string
  labelHi: string | null
  type: ContactDetail['type']
  value: string
}>

export const contactRows = (contacts: readonly ContactDetail[]): ContactRow[] =>
  contacts.map((c) =>
    keyed({ label: c.label, labelHi: c.labelHi ?? null, type: c.type, value: c.value }),
  )

// The Hindi label is sent with every row: the PUT replaces the list, and a
// row without it would lose its Hindi (cms-guide.md §11.3).
export const saveContacts = (rows: readonly ContactRow[]): SaveContactDetails => ({
  items: rows.map((r) => ({
    label: r.label.trim(),
    labelHi: r.labelHi?.trim() || null,
    type: r.type,
    value: r.value.trim(),
  })),
})

export const sameContacts = (a: readonly ContactRow[], b: readonly ContactRow[]) =>
  JSON.stringify(saveContacts(a)) === JSON.stringify(saveContacts(b))

// SaveContactDetailsDto: at most 50.
export const MAX_CONTACTS = 50

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Messages by row index and field, before sending; the backend checks again. */
export function checkContacts(rows: readonly ContactRow[]): Record<string, string> {
  const errors: Record<string, string> = {}
  rows.forEach((r, i) => {
    if (!r.label.trim()) errors[`${i}.label`] = 'Required'
    if (!r.value.trim()) errors[`${i}.value`] = 'Required'
    // §10.2: "Emails are checked; phone numbers are free text".
    else if (r.type === 'EMAIL' && !EMAIL.test(r.value.trim())) {
      errors[`${i}.value`] = 'Must be an email address'
    }
  })
  return errors
}
