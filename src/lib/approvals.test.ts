import { describe, expect, it } from 'vitest'
import type { Me } from '@/lib/api/client'
import { fixture, FIXTURES } from '@/test/fixtures/content'
import {
  canApproveSomething,
  changedLanguages,
  saveWaits,
  hasProposedPage,
  needsApproval,
  pendingMode,
  proposedItem,
  versionItem,
  versionSource,
  type ChangeRefs,
  type PendingChange,
  type Version,
} from './approvals'
import { toEditorState, toSaveBody, type Item, type ItemRef, type MediaRef } from './content-form'

const ME: Me = {
  id: 2,
  name: 'Ravi Kumar',
  email: 'ravi@example.invalid',
  mustChangePassword: false,
  isSuperAdmin: false,
  roles: [],
  permissions: ['content.news.view', 'content.news.edit'],
  allDepartments: false,
  departments: [],
  allLanguages: false,
  languages: ['en'],
}

const pending = (over: Partial<PendingChange> = {}): PendingChange => ({
  id: 9,
  action: 'EDIT',
  sentBy: { id: 2, name: 'Ravi Kumar' },
  sentAt: '2026-12-11T10:00:00.000Z',
  updatedAt: '2026-12-11T10:00:00.000Z',
  mine: false,
  ...over,
})

describe('canApproveSomething', () => {
  it('needs approve on some type, or Super Admin', () => {
    expect(canApproveSomething(ME)).toBe(false)
    expect(canApproveSomething({ ...ME, permissions: ['content.static.approve'] })).toBe(true)
    expect(canApproveSomething({ ...ME, isSuperAdmin: true })).toBe(true)
    // `submit` isn't approving (cms-access-and-workflow.md §5.4).
    expect(canApproveSomething({ ...ME, permissions: ['content.news.submit'] })).toBe(false)
  })
})

describe('needsApproval (§9.2)', () => {
  const { item } = fixture('news-phd-admissions-2027')
  it('only for a live page and a user who can’t publish directly', () => {
    const can = { ...item.can, publishDirectly: false }
    expect(needsApproval({ status: 'PUBLISHED', can })).toBe(true)
    expect(needsApproval({ status: 'DRAFT', can })).toBe(false)
    expect(needsApproval({ status: 'UNPUBLISHED', can })).toBe(false)
    expect(needsApproval({ status: 'PUBLISHED', can: { ...can, publishDirectly: true } })).toBe(
      false,
    )
  })
})

describe('pendingMode (§9.1 point 4)', () => {
  it('opens the page to the sender of an edit or a publish request only', () => {
    expect(pendingMode({ pendingChange: null })).toBe('open')
    expect(pendingMode({ pendingChange: pending({ mine: true }) })).toBe('sender')
    expect(pendingMode({ pendingChange: pending({ mine: true, action: 'PUBLISH' }) })).toBe(
      'sender',
    )
    expect(pendingMode({ pendingChange: pending({ mine: true, action: 'UNPUBLISH' }) })).toBe(
      'locked',
    )
    expect(pendingMode({ pendingChange: pending({ mine: true, action: 'DELETE' }) })).toBe('locked')
    expect(pendingMode({ pendingChange: pending() })).toBe('locked')
  })

  it('loads a proposed page for the sender of an edit only', () => {
    expect(hasProposedPage({ pendingChange: pending({ mine: true }) })).toBe(true)
    expect(hasProposedPage({ pendingChange: pending({ mine: true, action: 'PUBLISH' }) })).toBe(
      false,
    )
    expect(hasProposedPage({ pendingChange: pending() })).toBe(false)
  })
})

describe('versionSource', () => {
  it('says why each version was kept', () => {
    expect(versionSource({ source: 'BEFORE_CMS' })).toBe('Before the first CMS edit')
    expect(versionSource({ source: 'RESTORED', restoredFromNumber: 3 })).toBe(
      'Restored from version 3',
    )
    expect(versionSource({ source: 'APPROVED' })).toBe('Approved')
  })
})

/** Every page and file a page refers to, as GET /cms/approvals/{id}'s refs would. */
function refsOf(item: Item): ChangeRefs {
  const items = new Map<number, ItemRef>()
  const media = new Map<string, MediaRef>()
  JSON.stringify(item, (_, v: unknown) => {
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      const o = v as Record<string, unknown>
      if (typeof o.id === 'number' && typeof o.contentTypeKey === 'string') {
        items.set(o.id, o as unknown as ItemRef)
      }
      if (typeof o.id === 'string' && typeof o.mimeType === 'string') {
        media.set(o.id, o as unknown as MediaRef)
      }
    }
    return v
  })
  return { items: [...items.values()], media: [...media.values()] }
}

describe('proposedItem (§9.3: the sender loads the proposed page)', () => {
  it.each(FIXTURES)('%s: loading the proposal and saving it sends the proposal back', (name) => {
    const { item, form } = fixture(name)
    const body = toSaveBody(toEditorState(item, form), form, item)
    // The live page is another one: everything must come from the proposal.
    const live: Item = {
      ...item,
      title: 'Live title',
      sections: [],
      facts: [],
      contacts: [],
      hero: null,
      thumbnail: null,
      updatedAt: '2026-12-11T09:00:00.000Z',
    }
    const proposed = proposedItem(live, body, { form, refs: refsOf(item) })
    expect(toSaveBody(toEditorState(proposed, form), form, live)).toEqual({
      ...body,
      expectedUpdatedAt: live.updatedAt,
    })
  })

  it('names pages, files and tags from refs, the live page, then the tag groups', () => {
    const { item, form } = fixture('static-news-events')
    const body = toSaveBody(toEditorState(item, form), form, item)
    const proposed = proposedItem(
      { ...item, tags: [] },
      { ...body, tagIds: [77, 78], thumbnailMediaId: 'nowhere' },
      {
        form,
        refs: { items: [], media: [] },
        tagGroups: [
          { key: 'topic', name: 'Topic', tags: [{ id: 77, name: 'Craft', slug: 'craft' }] },
        ],
      },
    )
    expect(proposed.tags.map((t) => t.name)).toEqual(['Craft', 'Tag #78'])
    expect(proposed.thumbnail).toMatchObject({ id: 'nowhere', title: 'File nowhere' })
    // Sections still name their pages and files: they were on the live page.
    expect(proposed.sections).toEqual(
      item.sections.map((s) => expect.objectContaining({ title: s.title })),
    )
  })
})

describe('versionItem', () => {
  it('keeps the live page’s can and status of approval', () => {
    const { item } = fixture('news-phd-admissions-2027')
    const { can: _can, pendingChange: _p, lastRejection: _r, hindi: _h, ...old } = item
    const version: Version = {
      number: 3,
      source: 'SAVE',
      createdAt: item.updatedAt,
      changedFromNow: ['title'],
      item: { ...old, title: 'Older title' },
    }
    const shown = versionItem(version, item)
    expect(shown.title).toBe('Older title')
    expect(shown.can).toBe(item.can)
    expect(shown.hindi).toBe(item.hindi)
  })
})

describe('changedLanguages and saveWaits (cms-guide.md §11.1 points 4–5)', () => {
  // Sections with blocks, facts and Hindi.
  const { item, form } = fixture('programme-bachelor-of-design')
  const before = toEditorState(item, form)

  it('tells Hindi edits from English ones; structure is English', () => {
    expect(changedLanguages(before, before)).toEqual(new Set())
    expect(changedLanguages({ ...before, titleHi: 'नया' }, before)).toEqual(new Set(['hi']))
    expect(changedLanguages({ ...before, title: 'New' }, before)).toEqual(new Set(['en']))
    const withBlocks = before.sections.findIndex((s) => s.blocks.length > 0)
    expect(withBlocks).toBeGreaterThanOrEqual(0)
    const sections = before.sections.map((s, i) =>
      i === withBlocks ? { ...s, blocks: s.blocks.map((b) => ({ ...b, textHi: 'हिन्दी' })) } : s,
    )
    expect(changedLanguages({ ...before, sections }, before)).toEqual(new Set(['hi']))
    expect(changedLanguages({ ...before, sections: before.sections.slice(1) }, before)).toEqual(
      new Set(['en']),
    )
    // Fresh row keys aren't a change.
    expect(
      changedLanguages({ ...before, facts: before.facts.map((f) => ({ ...f, key: 'x' })) }, before),
    ).toEqual(new Set())
  })

  it('lets a Hindi approver’s Hindi-only change go live, and nothing else', () => {
    const live = { status: 'PUBLISHED' as const }
    const hindiApprover = {
      ...live,
      can: { ...item.can, edit: false, approve: false, approveHindi: true, publishDirectly: false },
    }
    expect(saveWaits(hindiApprover, new Set(['hi']))).toBe(false)
    expect(saveWaits(hindiApprover, new Set())).toBe(false)
    expect(saveWaits(hindiApprover, new Set(['en', 'hi']))).toBe(true)
    const editor = { ...live, can: { ...hindiApprover.can, edit: true, approveHindi: false } }
    expect(saveWaits(editor, new Set())).toBe(true)
    expect(saveWaits(editor, new Set(['hi']))).toBe(true)
    // Switch off, or a draft: never.
    expect(
      saveWaits({ ...editor, can: { ...editor.can, publishDirectly: true } }, new Set(['en'])),
    ).toBe(false)
    expect(saveWaits({ ...editor, status: 'DRAFT' }, new Set(['en']))).toBe(false)
  })
})
