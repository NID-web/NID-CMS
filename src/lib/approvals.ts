// Versions and approval (cms-guide.md §9, cms-access-and-workflow.md §5).
// For display only: the backend decides what waits, who may approve and what
// is refused, and its refusals are shown as it words them (CLAUDE.md).

import type { Me } from '@/lib/api/client'
import type { components } from '@/lib/api/schema'
import type { FormDefinition, Item, ItemRef, MediaRef, SaveBody, Tag } from '@/lib/content-form'

type Schemas = components['schemas']
export type ContentChange = Schemas['ContentChangeDto']
export type ChangeDetail = Schemas['ContentChangeDetailDto']
export type ChangeRefs = Schemas['ContentChangeRefsDto']
export type ChangeAction = ContentChange['action']
export type ChangeStatus = ContentChange['status']
export type PendingChange = Schemas['CmsPendingChangeDto']
export type Rejection = Schemas['CmsRejectionDto']
export type ApprovalCounts = Schemas['ApprovalCountsDto']
export type VersionSummary = Schemas['CmsContentVersionSummaryDto']
export type Version = Schemas['CmsContentVersionDto']
type DepartmentRef = Schemas['DepartmentRefDto']
type TagGroup = Schemas['CmsTagGroupDto']

export const CHANGE_STATUS_LABEL: Record<ChangeStatus, string> = {
  PENDING: 'Waiting',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
  WITHDRAWN: 'Withdrawn',
  // §9.2: deleting a page cancels its waiting change.
  CANCELLED: 'Cancelled',
}

/** What a change asks for, as a short label (lists, chips). */
export const CHANGE_ACTION_LABEL: Record<ChangeAction, string> = {
  EDIT: 'Edit',
  PUBLISH: 'Publish',
  UNPUBLISH: 'Unpublish',
  DELETE: 'Delete',
}

/** What a change asks for, inside a sentence: "Ravi sent a change to this page". */
export const CHANGE_ACTION_PHRASE: Record<ChangeAction, string> = {
  EDIT: 'a change to this page',
  PUBLISH: 'a request to publish this page',
  UNPUBLISH: 'a request to unpublish this page',
  DELETE: 'a request to delete this page',
}

/** §9.3 versions: why each version was kept. */
export function versionSource(v: Pick<VersionSummary, 'source' | 'restoredFromNumber'>): string {
  switch (v.source) {
    case 'BEFORE_CMS':
      return 'Before the first CMS edit'
    case 'CREATED':
      return 'Created'
    case 'SAVE':
      return 'Saved'
    case 'APPROVED':
      return 'Approved'
    case 'RESTORED':
      return v.restoredFromNumber ? `Restored from version ${v.restoredFromNumber}` : 'Restored'
  }
}

export const LANGUAGE_LABEL: Record<string, string> = { en: 'English', hi: 'Hindi' }
export const languagesLabel = (codes: readonly string[]) =>
  codes.map((c) => LANGUAGE_LABEL[c] ?? c.toUpperCase()).join(' and ')

/**
 * Whether to offer "To approve": the user holds `approve` on some type (any
 * department or language), or is a Super Admin. The list itself is the
 * backend's: only changes this user may approve (§9.3).
 */
export function canApproveSomething(me: Me): boolean {
  return me.isSuperAdmin || me.permissions.some((code) => /^content\.[^.]+\.approve$/.test(code))
}

/** §9.1 point 1: only a published page is live; approval guards nothing else. */
export const isLive = (item: Pick<Item, 'status'>) => item.status === 'PUBLISHED'

/**
 * §9.2: a change to this page waits for approval. True for a save (and so a
 * version restore, an unpublish or a delete) of a live page by a user who
 * can't publish directly. Publishing waits whenever `publishDirectly` is
 * false; that label lives in statusActions.
 */
export const needsApproval = (item: Pick<Item, 'status' | 'can'>) =>
  isLive(item) && !item.can.publishDirectly

/**
 * How the editor treats a page with a waiting change (§9.1 point 4):
 * - `open`: no waiting change.
 * - `sender`: the user sent it and may keep saving: an EDIT (the same change
 *   is updated) or a PUBLISH request (the draft isn't live, and the approver
 *   approves it as it is then).
 * - `locked`: read-only until it's decided. Someone else's change, or the
 *   user's own unpublish or delete request ("You already sent a change for
 *   this page. Withdraw it first.").
 */
export type PendingMode = 'open' | 'sender' | 'locked'

export function pendingMode(item: Pick<Item, 'pendingChange'>): PendingMode {
  const change = item.pendingChange
  if (!change) return 'open'
  if (change.mine && (change.action === 'EDIT' || change.action === 'PUBLISH')) return 'sender'
  return 'locked'
}

/** §9.2: only the sender of an EDIT has a proposed page to load. */
export const hasProposedPage = (item: Pick<Item, 'pendingChange'>) =>
  !!item.pendingChange?.mine && item.pendingChange.action === 'EDIT'

export type Language = 'en' | 'hi'

/**
 * The languages an edit touches, comparing the form with what it started
 * from: a `…Hi` value is Hindi, anything else English, and adding, removing
 * or moving rows is English too (cms-guide.md §11.1 point 4: the structure
 * belongs to English). The form's own row keys don't count.
 */
export function changedLanguages(now: unknown, before: unknown): Set<Language> {
  const found = new Set<Language>()
  const walk = (a: unknown, b: unknown, hindi: boolean) => {
    if (Array.isArray(a) && Array.isArray(b)) {
      // Rows added or removed: the rows after them no longer line up.
      if (a.length !== b.length) found.add('en')
      else a.forEach((row, i) => walk(row, b[i], hindi))
      return
    }
    if (a && b && typeof a === 'object' && typeof b === 'object') {
      const x = a as Record<string, unknown>
      const y = b as Record<string, unknown>
      for (const name of new Set([...Object.keys(x), ...Object.keys(y)])) {
        if (name !== 'key') walk(x[name], y[name], hindi || name.endsWith('Hi'))
      }
      return
    }
    if (!Object.is(a ?? null, b ?? null)) found.add(hindi ? 'hi' : 'en')
  }
  walk(now, before, false)
  return found
}

/**
 * §9.2 and §11.1 point 5: whether saving this edit of a live page waits for
 * approval. It goes live when the user may approve every language it
 * changes: a Hindi approver's Hindi-only change goes live even though
 * `publishDirectly` (which is about English) is false. With nothing changed
 * yet, it is what the user's edits would touch: Hindi only for a Hindi-only
 * editor, English for anyone else.
 */
export function saveWaits(item: Pick<Item, 'status' | 'can'>, languages: Set<Language>): boolean {
  if (!needsApproval(item)) return false
  if (languages.size === 0) return item.can.edit || !item.can.approveHindi
  return [...languages].some((l) => (l === 'en' ? !item.can.approve : !item.can.approveHindi))
}

/** What a 202 means (§9.2), for the snackbar after it. */
export const SENT_FOR_APPROVAL: Record<ChangeAction, string> = {
  EDIT: 'Sent for approval. Your change goes live once an approver approves it.',
  PUBLISH: 'Sent for approval. The page goes live once an approver approves it.',
  UNPUBLISH: 'Sent for approval. The page stays on the website until an approver approves it.',
  DELETE: 'Sent for approval. The page stays on the website until an approver approves it.',
}

// ---- the sender's proposed page --------------------------------------------

export interface ProposedOptions {
  form: FormDefinition
  refs: ChangeRefs
  /** /cms/tags, for the names of tags the live page doesn't have. */
  tagGroups?: readonly TagGroup[]
  /** /cms/departments, for a page the change moves. */
  departments?: readonly DepartmentRef[]
  /** A content type's name, for a list section's type. */
  typeName?: (key: string) => string | undefined
}

// Swagger types `links` and the save body's link values as free-form, so
// these are the save shapes LinkDefinitionDto.kind describes (§7.3).
interface PersonBody {
  personId: number
  roleLabel: string | null
  roleLabelHi?: string | null
}
interface PositionBody {
  title: string
  titleHi?: string | null
  startDate: string | null
  endDate: string | null
}
interface ScheduleBody {
  campusId: number | null
  venue: string | null
  startDate: string | null
  endDate: string | null
}

/**
 * GET /cms/approvals/{id}'s `proposed` (a save body, with ids) as a page in
 * the GET shape, so the sender's edit screen can load it and the review can
 * show it beside the live page (§9.3). Titles of the pages and files it
 * refers to come from `refs`, then from the live page; everything a save
 * doesn't carry (slug, status, `can`, `updatedAt`…) is the live page's, so
 * saving it again still sends the live `updatedAt` as `expectedUpdatedAt`.
 */
export function proposedItem(live: Item, body: SaveBody, options: ProposedOptions): Item {
  const known = collectRefs(live)
  for (const ref of options.refs.items) known.items.set(ref.id, ref)
  for (const ref of options.refs.media) known.media.set(ref.id, ref)
  const item = (id: number): ItemRef =>
    known.items.get(id) ?? {
      id,
      slug: '',
      title: `Page #${id}`,
      contentTypeKey: '',
      status: 'PUBLISHED',
      deleted: false,
    }
  const media = (id: string): MediaRef =>
    known.media.get(id) ?? { id, url: '', mimeType: '', title: `File ${id}` }
  const optionalItem = (id: number | null | undefined) => (id == null ? null : item(id))
  const optionalMedia = (id: string | null | undefined) => (id == null ? null : media(id))

  const tags = new Map<number, Tag>(live.tags.map((t) => [t.id, t]))
  for (const group of options.tagGroups ?? []) {
    for (const t of group.tags) {
      if (!tags.has(t.id)) {
        tags.set(t.id, { ...t, taxonomyKey: group.key, taxonomyName: group.name })
      }
    }
  }

  const department =
    live.department?.id === body.departmentId
      ? live.department
      : (options.departments?.find((d) => d.id === body.departmentId) ?? {
          id: body.departmentId,
          key: '',
          name: `Department #${body.departmentId}`,
        })

  const links: Item['links'] = { ...live.links }
  for (const def of options.form.links) {
    if (!def.editable || !(def.name in body.links)) continue
    const raw = body.links[def.name]
    switch (def.kind) {
      case 'item':
        links[def.name] = optionalItem(raw as number | null)
        break
      case 'items':
        links[def.name] = ((raw as number[] | null) ?? []).map(item)
        break
      case 'people':
        links[def.name] = ((raw as PersonBody[] | null) ?? []).map((r) => ({
          person: item(r.personId),
          roleLabel: r.roleLabel ?? null,
          roleLabelHi: r.roleLabelHi ?? null,
        }))
        break
      case 'positions':
        links[def.name] = ((raw as PositionBody[] | null) ?? []).map((r) => ({
          title: r.title,
          titleHi: r.titleHi ?? null,
          startDate: r.startDate ?? null,
          endDate: r.endDate ?? null,
        }))
        break
      case 'schedules':
        links[def.name] = ((raw as ScheduleBody[] | null) ?? []).map((r) => ({
          campus: optionalItem(r.campusId),
          venue: r.venue ?? null,
          startDate: r.startDate ?? null,
          endDate: r.endDate ?? null,
        }))
        break
      case 'media':
        links[def.name] = optionalMedia(raw as string | null)
        break
    }
  }

  const liveTypes = new Map(
    live.sections.flatMap((s) =>
      s.structured ? [[s.structured.contentType.key, s.structured.contentType]] : [],
    ),
  )

  return {
    ...live,
    title: body.title,
    titleHi: body.titleHi,
    summary: body.summary,
    summaryHi: body.summaryHi,
    publishedAt: body.publishedAt,
    expiryAt: body.expiryAt,
    isFeatured: body.isFeatured,
    orderIndex: body.orderIndex,
    department,
    thumbnail: optionalMedia(body.thumbnailMediaId),
    hero: body.hero
      ? {
          mode: body.hero.mediaIds.length > 1 ? 'CAROUSEL' : 'STATIC',
          media: body.hero.mediaIds.map(media),
        }
      : null,
    fields: body.fields,
    links,
    sections: body.sections.map((s, i) => ({
      id: 0,
      sectionType: s.sectionType,
      title: s.title ?? null,
      titleHi: s.titleHi,
      orderIndex: i,
      isEnabled: s.isEnabled,
      blocks: (s.blocks ?? []).map((b, j) => ({
        id: 0,
        blockType: b.blockType,
        orderIndex: j,
        text: b.text ?? null,
        textHi: b.textHi ?? null,
        media: optionalMedia(b.mediaId),
        item: optionalItem(b.itemId),
        url: b.url ?? null,
      })),
      structured: s.structured
        ? {
            contentType: liveTypes.get(s.structured.contentTypeKey) ?? {
              key: s.structured.contentTypeKey,
              displayName:
                options.typeName?.(s.structured.contentTypeKey) ?? s.structured.contentTypeKey,
            },
            mode: s.structured.mode,
            items: (s.structured.itemIds ?? []).map(item),
            filter: s.structured.filter ?? null,
            sort: s.structured.sort ?? null,
            resultLimit: s.structured.resultLimit ?? null,
          }
        : null,
    })),
    facts: body.facts.map((f) => ({ id: 0, ...f })),
    contacts: body.contacts.map((c) => ({ id: 0, ...c, personName: c.personName ?? null })),
    tags: body.tagIds.map(
      (id) =>
        tags.get(id) ?? { id, name: `Tag #${id}`, slug: '', taxonomyKey: '', taxonomyName: '' },
    ),
    seo: body.seo
      ? (() => {
          const { ogImageMediaId, ...rest } = body.seo
          return { ...rest, ogImage: optionalMedia(ogImageMediaId) }
        })()
      : null,
  }
}

/** Every page and file the live page refers to, by id. */
function collectRefs(live: Item) {
  const items = new Map<number, ItemRef>()
  const media = new Map<string, MediaRef>()
  const visit = (value: unknown) => {
    if (Array.isArray(value)) {
      value.forEach(visit)
      return
    }
    if (!value || typeof value !== 'object') return
    const v = value as Record<string, unknown>
    if (typeof v.id === 'number' && typeof v.contentTypeKey === 'string') {
      items.set(v.id, v as unknown as ItemRef)
    } else if (typeof v.id === 'string' && typeof v.mimeType === 'string') {
      media.set(v.id, v as unknown as MediaRef)
    }
    Object.values(v).forEach(visit)
  }
  visit([live.thumbnail, live.hero, live.links, live.sections, live.seo])
  return { items, media }
}

/**
 * GET /versions/{n}'s `item` as a page to show read-only: the GET shape
 * without `can`, `pendingChange` and `lastRejection` (§9.3), which are the
 * live page's here. A version kept before Hindi (Phase F) has no `hindi`.
 */
export function versionItem(version: Version, live: Item): Item {
  const item = version.item as Partial<Item>
  return {
    ...live,
    ...item,
    hindi: item.hindi ?? live.hindi,
    can: live.can,
    pendingChange: live.pendingChange,
    lastRejection: live.lastRejection,
  } as Item
}
