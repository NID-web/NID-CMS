// Creating, publishing, unpublishing, deleting and restoring pages
// (cms-guide.md §8). For display only: the backend checks every call and its
// refusals are shown as it words them (CLAUDE.md).

import type { Me } from '@/lib/api/client'
import type { components } from '@/lib/api/schema'
import type { Department } from '@/lib/departments'
import type { FormDefinition, Item } from '@/lib/content-form'
import { badRequestMessages, contentChangedMessage } from '@/lib/save-errors'

type Schemas = components['schemas']
export type CreateBody = Schemas['CreateCmsContentItemDto']
export type ContentUsage = Schemas['CmsContentUsageDto']

/** CreateCmsContentItemDto's rules (the backend's SLUG_PATTERN and MAX_SLUG; §8.2). */
export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
export const SLUG_MAX = 200
export const TITLE_MAX = 300

export interface NewPageInput {
  title: string
  slug: string
  departmentId: number | ''
  copy: boolean
  copyFromId: number | null
}

export type NewPageErrors = Partial<
  Record<'title' | 'slug' | 'departmentId' | 'copyFromId', string>
> & { general?: string[] }

/** Checked before sending, so the editor hears at once; the backend checks again. */
export function checkNewPage(input: NewPageInput): NewPageErrors {
  const errors: NewPageErrors = {}
  const title = input.title.trim()
  if (!title) errors.title = 'Enter a title.'
  else if (title.length > TITLE_MAX) errors.title = `At most ${TITLE_MAX} characters.`
  const slug = input.slug.trim()
  if (!slug) errors.slug = 'Enter a slug.'
  else if (slug.length > SLUG_MAX) errors.slug = `At most ${SLUG_MAX} characters.`
  else if (!SLUG_PATTERN.test(slug)) {
    errors.slug = 'Lowercase letters (a-z) and digits, with single hyphens between words.'
  }
  if (input.departmentId === '') errors.departmentId = 'Choose a department.'
  if (input.copy && input.copyFromId === null) errors.copyFromId = 'Choose the page to copy.'
  return errors
}

export const hasNewPageErrors = (errors: NewPageErrors) =>
  Object.entries(errors).some(([key, value]) => (key === 'general' ? !!value?.length : !!value))

export function toCreateBody(type: string, input: NewPageInput): CreateBody {
  return {
    type,
    title: input.title.trim(),
    slug: input.slug.trim(),
    departmentId: Number(input.departmentId),
    ...(input.copy && input.copyFromId !== null && { copyFromId: input.copyFromId }),
  }
}

const CREATE_FIELD = /^(title|slug|departmentId|copyFromId)\b[\s:]*/

/**
 * A 400 from POST /cms/content-items, each message under its field: `slug
 * "x" is already used`, `departmentId: department 9 not found or not active`,
 * `copyFromId: item 4 is a static, not a news`. The rest (a copied page that
 * breaks a save rule, §8.2) is listed as the backend says it.
 */
export function placeCreateErrors(body: unknown): NewPageErrors {
  const errors: NewPageErrors = {}
  const general: string[] = []
  for (const message of badRequestMessages(body)) {
    const field = CREATE_FIELD.exec(message)?.[1] as keyof Omit<NewPageErrors, 'general'>
    if (!field) {
      general.push(message)
      continue
    }
    // "departmentId: …" reads better without its path; "slug "x" is…" keeps it.
    const text = message.startsWith(`${field}:`) ? message.slice(field.length + 1).trim() : message
    const sentence = text[0].toUpperCase() + text.slice(1)
    errors[field] = errors[field] ? `${errors[field]} ${sentence}` : sentence
  }
  if (general.length) errors.general = general
  return errors
}

/**
 * The departments to offer for a new page of this type (§8.2: one the user
 * can `create` in). /auth/me lists the departments of all the user's roles
 * together, not per permission, so a user whose create role covers Web and
 * whose view-only role covers RTI is offered both; the backend refuses RTI
 * with its own message, which the dialog shows.
 */
export function createDepartments(me: Me | null | undefined, departments: readonly Department[]) {
  if (!me) return []
  const active = departments.filter((d) => d.isActive)
  if (me.isSuperAdmin || me.allDepartments) return active
  const mine = new Set(me.departments.map((d) => d.id))
  return active.filter((d) => mine.has(d.id))
}

export interface StatusActions {
  /** The Publish button's label, or null when it isn't offered. */
  publish: 'Publish' | 'Send for approval' | null
  unpublish: boolean
  delete: boolean
  /** Unpublishing or deleting this page waits for approval (§9.2): the confirm says so. */
  viaApproval: boolean
  /** A delete now cancels the change waiting for approval (§9.1 point 4). */
  cancelsPending: boolean
}

/**
 * Which status buttons to show (§8.3): a draft's first publish needs `edit`,
 * publishing an unpublished page again and unpublishing need `delete`;
 * delete needs `delete` (§8.1). ContentCanDto: when `publishDirectly` is
 * false a publish is sent for approval, and so is unpublishing or deleting
 * a live page (§9.2). While a change waits (§9.1 point 4) nothing else may
 * be asked for; only a delete that happens now, which cancels the change.
 */
export function statusActions(
  item: Pick<Item, 'status' | 'can'> & Partial<Pick<Item, 'pendingChange'>>,
): StatusActions {
  const pending = !!item.pendingChange
  const viaApproval = item.status === 'PUBLISHED' && !item.can.publishDirectly
  const mayPublish =
    (item.status === 'DRAFT' && item.can.edit) || (item.status === 'UNPUBLISHED' && item.can.delete)
  return {
    publish:
      mayPublish && !pending ? (item.can.publishDirectly ? 'Publish' : 'Send for approval') : null,
    unpublish: item.status === 'PUBLISHED' && item.can.delete && !pending,
    delete: item.can.delete && !(pending && viaApproval),
    viaApproval,
    cancelsPending: pending,
  }
}

/**
 * §8.3: publishing an incomplete page gives a 400 with the save rules'
 * messages. "fields is required for news items" (a page never saved with its
 * own fields) names no field, so it is put on each required one, where the
 * editor fills it in.
 */
export function publishMessages(body: unknown, form: FormDefinition): string[] {
  return badRequestMessages(body).flatMap((message) => {
    if (!/^fields is required\b/.test(message)) return [message]
    const required = form.fields.filter((f) => f.required)
    return required.length ? required.map((f) => `fields.${f.name} is required`) : [message]
  })
}

/**
 * §9.3: a 409 `CHANGE_PENDING` carries the backend's sentence ("X sent a
 * change for this page on …. It must be approved, rejected or withdrawn
 * first."), shown as it is. Null for any other body.
 */
export function changePendingMessage(body: unknown): string | null {
  if (!body || typeof body !== 'object') return null
  const b = body as { reason?: unknown; message?: unknown }
  if (b.reason !== 'CHANGE_PENDING') return null
  return typeof b.message === 'string' && b.message
    ? b.message
    : 'A change to this page is waiting for approval.'
}

/**
 * A 409 from a save, a status change or a version restore, in the backend's
 * words: CONTENT_CHANGED (someone saved since the page was loaded, §7.2) or
 * CHANGE_PENDING (a change waits for approval, §9.3).
 */
export function conflictMessage(body: unknown): string {
  return (
    contentChangedMessage(body) ??
    changePendingMessage(body) ??
    (badRequestMessages(body).join(' ') || 'This page has changed.')
  )
}

/** §8.4: what restoring does to this page, for the confirm step. */
export function restoreOutcome(status: Item['status']): string {
  return status === 'DRAFT'
    ? 'It comes back as a draft.'
    : 'It comes back unpublished, so someone can check it before it goes on the website again.'
}

/** "2 menus and 3 pages", or null when the page isn't used anywhere. */
export function usageSummary(usage: ContentUsage): string | null {
  const parts = [
    plural(usage.menus.length, 'menu'),
    plural(new Set(usage.pages.map((p) => p.item.id)).size, 'page'),
  ].filter((p): p is string => p !== null)
  return parts.length ? parts.join(' and ') : null
}

function plural(n: number, word: string): string | null {
  if (n === 0) return null
  return `${n} ${word}${n === 1 ? '' : 's'}`
}
