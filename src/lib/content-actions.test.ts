import { describe, expect, it } from 'vitest'
import type { Me } from '@/lib/api/client'
import { fixture } from '@/test/fixtures/content'
import {
  changePendingMessage,
  checkNewPage,
  createDepartments,
  hasNewPageErrors,
  placeCreateErrors,
  publishMessages,
  restoreOutcome,
  statusActions,
  toCreateBody,
  usageSummary,
  type NewPageInput,
} from './content-actions'
import type { Department } from './departments'

const INPUT: NewPageInput = {
  title: 'CMS Test news',
  slug: 'cms-test-news',
  departmentId: 1,
  copy: false,
  copyFromId: null,
}

describe('checkNewPage', () => {
  it('accepts a complete page', () => {
    expect(hasNewPageErrors(checkNewPage(INPUT))).toBe(false)
  })

  it.each([
    ['', 'Enter a slug.'],
    ['Has Capitals', 'Lowercase letters (a-z) and digits, with single hyphens between words.'],
    ['double--hyphen', 'Lowercase letters (a-z) and digits, with single hyphens between words.'],
    ['-leading', 'Lowercase letters (a-z) and digits, with single hyphens between words.'],
    ['a'.repeat(201), 'At most 200 characters.'],
  ])('slug %j: %s', (slug, message) => {
    expect(checkNewPage({ ...INPUT, slug }).slug).toBe(message)
  })

  it('needs a title, a department, and the page to copy when copying', () => {
    expect(checkNewPage({ ...INPUT, title: '  ', departmentId: '', copy: true })).toEqual({
      title: 'Enter a title.',
      departmentId: 'Choose a department.',
      copyFromId: 'Choose the page to copy.',
    })
  })
})

describe('toCreateBody', () => {
  it('sends copyFromId only when copying', () => {
    expect(toCreateBody('news', { ...INPUT, copyFromId: 9 })).toEqual({
      type: 'news',
      title: 'CMS Test news',
      slug: 'cms-test-news',
      departmentId: 1,
    })
    expect(toCreateBody('news', { ...INPUT, title: ' X ', copy: true, copyFromId: 9 })).toEqual({
      type: 'news',
      title: 'X',
      slug: 'cms-test-news',
      departmentId: 1,
      copyFromId: 9,
    })
  })
})

describe('placeCreateErrors', () => {
  it('puts the backend’s messages under their fields and lists the rest', () => {
    expect(
      placeCreateErrors({
        message: [
          'slug "cms-test" is used by a deleted page (it can be restored)',
          'departmentId: department 9 not found or not active',
          'copyFromId: item 4 is a static, not a news',
          'sections[0].blocks[1].itemId: item 77 is deleted',
        ],
      }),
    ).toEqual({
      slug: 'Slug "cms-test" is used by a deleted page (it can be restored)',
      departmentId: 'Department 9 not found or not active',
      copyFromId: 'Item 4 is a static, not a news',
      general: ['sections[0].blocks[1].itemId: item 77 is deleted'],
    })
  })
})

const departments: Department[] = [
  { id: 1, key: 'web', name: 'Web', isActive: true, orderIndex: 1, itemCount: 0 },
  { id: 2, key: 'rti', name: 'RTI', isActive: true, orderIndex: 2, itemCount: 0 },
  { id: 3, key: 'old', name: 'Old', isActive: false, orderIndex: 3, itemCount: 0 },
] as Department[]

const me = (over: Partial<Me>): Me => ({
  id: 2,
  name: 'Ravi',
  email: 'ravi@example.invalid',
  mustChangePassword: false,
  isSuperAdmin: false,
  roles: [],
  permissions: ['content.news.create'],
  allDepartments: false,
  departments: [{ id: 2, key: 'rti', name: 'RTI' }],
  allLanguages: false,
  languages: ['en'],
  ...over,
})

describe('createDepartments', () => {
  it('offers the active departments the user’s roles cover', () => {
    expect(createDepartments(me({}), departments).map((d) => d.key)).toEqual(['rti'])
    expect(createDepartments(me({ allDepartments: true }), departments).map((d) => d.key)).toEqual([
      'web',
      'rti',
    ])
    expect(createDepartments(me({ isSuperAdmin: true }), departments).map((d) => d.key)).toEqual([
      'web',
      'rti',
    ])
    expect(createDepartments(null, departments)).toEqual([])
  })
})

const can = (over: Partial<Parameters<typeof statusActions>[0]['can']> = {}) => ({
  create: true,
  edit: true,
  editHindi: true,
  delete: true,
  approve: true,
  approveHindi: true,
  publishDirectly: true,
  ...over,
})

describe('statusActions (cms-guide.md §8.3)', () => {
  it('a draft is published with edit', () => {
    expect(statusActions({ status: 'DRAFT', can: can({ delete: false }) })).toEqual({
      publish: 'Publish',
      unpublish: false,
      delete: false,
      viaApproval: false,
      cancelsPending: false,
    })
  })

  it('an unpublished page is published again only with delete', () => {
    expect(statusActions({ status: 'UNPUBLISHED', can: can({ delete: false }) }).publish).toBeNull()
    expect(statusActions({ status: 'UNPUBLISHED', can: can({ edit: false }) }).publish).toBe(
      'Publish',
    )
  })

  it('a published page is unpublished with delete', () => {
    expect(statusActions({ status: 'PUBLISHED', can: can() })).toEqual({
      publish: null,
      unpublish: true,
      delete: true,
      viaApproval: false,
      cancelsPending: false,
    })
    expect(statusActions({ status: 'PUBLISHED', can: can({ delete: false }) }).unpublish).toBe(
      false,
    )
  })

  it('says "Send for approval" when the change would wait (§9.2)', () => {
    expect(statusActions({ status: 'DRAFT', can: can({ publishDirectly: false }) }).publish).toBe(
      'Send for approval',
    )
    // Unpublishing or deleting a live page waits too; a draft's delete doesn't.
    expect(
      statusActions({ status: 'PUBLISHED', can: can({ publishDirectly: false }) }),
    ).toMatchObject({ unpublish: true, delete: true, viaApproval: true })
    expect(
      statusActions({ status: 'DRAFT', can: can({ publishDirectly: false }) }).viaApproval,
    ).toBe(false)
  })

  it('offers only a delete that happens now while a change waits (§9.1 point 4)', () => {
    const pendingChange = {
      id: 3,
      action: 'EDIT' as const,
      sentAt: '2026-12-11T10:00:00.000Z',
      updatedAt: '2026-12-11T10:00:00.000Z',
      mine: false,
    }
    expect(statusActions({ status: 'PUBLISHED', can: can(), pendingChange })).toEqual({
      publish: null,
      unpublish: false,
      delete: true,
      viaApproval: false,
      cancelsPending: true,
    })
    // Deleting would itself wait: refused while one change waits, so not offered.
    expect(
      statusActions({ status: 'PUBLISHED', can: can({ publishDirectly: false }), pendingChange })
        .delete,
    ).toBe(false)
    // A draft with a publish request: deleting it happens now.
    const draft = statusActions({
      status: 'DRAFT',
      can: can({ publishDirectly: false }),
      pendingChange: { ...pendingChange, action: 'PUBLISH' as const },
    })
    expect(draft).toMatchObject({ publish: null, delete: true, cancelsPending: true })
  })
})

describe('publishMessages', () => {
  const { form } = fixture('news-phd-admissions-2027')

  it('puts "fields is required" on each required field of the type', () => {
    expect(
      publishMessages(
        { message: ['fields is required for news items', 'title is required'] },
        form,
      ),
    ).toEqual(['fields.body is required', 'title is required'])
  })

  it('keeps every other message as it is', () => {
    expect(publishMessages({ message: 'fields.body is required' }, form)).toEqual([
      'fields.body is required',
    ])
  })
})

describe('changePendingMessage', () => {
  it('is the backend’s sentence for CHANGE_PENDING, and null otherwise', () => {
    const message = 'You already sent a change for this page. Withdraw it first.'
    expect(changePendingMessage({ reason: 'CHANGE_PENDING', message, changeId: 3 })).toBe(message)
    expect(changePendingMessage({ reason: 'CONTENT_CHANGED', message })).toBeNull()
    expect(changePendingMessage(undefined)).toBeNull()
  })
})

describe('restoreOutcome and usageSummary', () => {
  it('a draft stays a draft; anything else comes back unpublished (§8.4)', () => {
    expect(restoreOutcome('DRAFT')).toBe('It comes back as a draft.')
    expect(restoreOutcome('PUBLISHED')).toMatch(/^It comes back unpublished/)
  })

  it('counts menus and distinct pages', () => {
    const page = (id: number, where: string) => ({
      item: {
        id,
        slug: `p${id}`,
        title: `P${id}`,
        contentTypeKey: 'static',
        status: 'PUBLISHED' as const,
        deleted: false,
      },
      where,
    })
    expect(usageSummary({ menus: [], pages: [] })).toBeNull()
    expect(
      usageSummary({
        menus: [{ menuKey: 'header', menuName: 'Header', asParent: false }],
        pages: [page(1, 'Section "A": page card'), page(1, 'Section "B": link'), page(2, 'x')],
      }),
    ).toBe('1 menu and 2 pages')
  })
})
