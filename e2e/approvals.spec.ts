import { expect, test, type Page } from '@playwright/test'
import type { components } from '../src/lib/api/schema'
import { editorBackend, editorUrl, fixture, type Item, type SaveBody } from './editor-mock'
import { NEWS_EDITOR, SUPER_ADMIN } from './mock-api'

// Versions and approval (cms-guide.md §9, cms-access-and-workflow.md §5)
// against a scripted backend, on a real published news item from the local
// backend (src/test/fixtures/content).

type Schemas = components['schemas']
type Change = Schemas['ContentChangeDto']
type ChangeDetail = Schemas['ContentChangeDetailDto']

const NEWS = fixture<Item>('item-news-phd-admissions-2027.json')
const ITEM_PATH = `/api/backend/cms/content-items/${NEWS.id}`
const SENT_AT = '2026-12-11T10:00:00.000Z'
const RAVI = { id: NEWS_EDITOR.id, name: NEWS_EDITOR.name }
const ASHA = { id: SUPER_ADMIN.id, name: SUPER_ADMIN.name }

/** The page as an editor without approve sees it while approval is on. */
const EDITOR_VIEW: Item = {
  ...NEWS,
  can: { ...NEWS.can, approve: false, approveHindi: false, publishDirectly: false },
}

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const titleField = (page: Page) => page.getByRole('textbox', { name: 'Title', exact: true })
const banner = (page: Page, text: string) => page.getByRole('alert').filter({ hasText: text })

const change = (over: Partial<Change> = {}): Change => ({
  id: 41,
  action: 'EDIT',
  languages: ['en'],
  status: 'PENDING',
  item: {
    id: NEWS.id,
    slug: NEWS.slug,
    title: NEWS.title,
    contentTypeKey: 'news',
    status: 'PUBLISHED',
    deleted: false,
  },
  sentBy: RAVI,
  sentAt: SENT_AT,
  updatedAt: SENT_AT,
  seen: true,
  ...over,
})

/** A body as the editor would save NEWS with a new title. */
function proposal(title: string): SaveBody {
  return {
    expectedUpdatedAt: NEWS.updatedAt,
    title,
    titleHi: NEWS.titleHi ?? null,
    summary: NEWS.summary ?? null,
    summaryHi: NEWS.summaryHi ?? null,
    publishedAt: NEWS.publishedAt ?? null,
    expiryAt: NEWS.expiryAt ?? null,
    isFeatured: NEWS.isFeatured,
    orderIndex: NEWS.orderIndex ?? null,
    departmentId: NEWS.department!.id,
    thumbnailMediaId: NEWS.thumbnail?.id ?? null,
    hero: NEWS.hero ? { mediaIds: NEWS.hero.media.map((m) => m.id) } : null,
    fields: NEWS.fields ?? null,
    links: {},
    sections: NEWS.sections.map((s) => ({
      sectionType: s.sectionType,
      title: s.title ?? null,
      titleHi: s.titleHi ?? null,
      isEnabled: s.isEnabled,
      blocks: s.blocks.map((b) => ({
        blockType: b.blockType,
        text: b.text ?? null,
        ...((b.blockType === 'TEXT' || b.blockType === 'LINK') && { textHi: b.textHi ?? null }),
        mediaId: b.media?.id ?? null,
        itemId: b.item?.id ?? null,
        url: b.url ?? null,
      })),
    })),
    facts: [],
    contacts: [],
    tagIds: NEWS.tags.map((t) => t.id),
    seo: null,
  }
}

const detail = (over: Partial<ChangeDetail> = {}): ChangeDetail => ({
  ...change(),
  live: NEWS as unknown as ChangeDetail['live'],
  proposed: proposal('Admissions for PhD in Design 2027: dates moved'),
  changedParts: ['title'],
  refs: { items: [], media: [] },
  ...over,
})

test.describe('the editor while approval is on (§9.2)', () => {
  test('Save reads "Send for approval"; a 202 says so and shows the pending change', async ({
    page,
  }) => {
    const backend = await editorBackend(page, { item: EDITOR_VIEW, me: NEWS_EDITOR })
    const { api } = backend
    const sentTitle = 'Admissions for PhD in Design 2027: dates moved'
    backend.onSave(() => {
      backend.setItem({
        ...EDITOR_VIEW,
        pendingChange: {
          id: 41,
          action: 'EDIT',
          sentBy: RAVI,
          sentAt: SENT_AT,
          updatedAt: SENT_AT,
          mine: true,
        },
      })
      return { status: 202, body: change() }
    })
    api.on('GET', '/api/backend/cms/approvals/41', () => ({
      status: 200,
      body: detail({ proposed: proposal(sentTitle) }),
    }))

    await page.goto(editorUrl(NEWS))
    await expect(banner(page, 'your changes are sent for approval')).toBeVisible()
    await expect(button(page, 'Save')).toHaveCount(0)
    await titleField(page).fill(sentTitle)
    await button(page, 'Send for approval').click()

    await expect(
      page.getByText('Sent for approval. Your change goes live once an approver approves it.'),
    ).toBeVisible()
    expect(backend.saves).toHaveLength(1)
    expect(backend.saves[0].expectedUpdatedAt).toBe(NEWS.updatedAt)
    // The pending change: the sender's banner, and the form shows what was sent.
    const pending = banner(page, 'Waiting for approval')
    await expect(pending).toContainText('You sent a change to this page on 11 Dec 2026')
    await expect(pending.getByRole('button', { name: 'Withdraw' })).toBeVisible()
    await expect(titleField(page)).toHaveValue(sentTitle)
    // The live title stays in the header: the website hasn't changed.
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(NEWS.title)
  })

  test('someone else’s waiting change makes the page read-only', async ({ page }) => {
    const { api } = await editorBackend(page, {
      item: {
        ...NEWS,
        pendingChange: {
          id: 41,
          action: 'UNPUBLISH',
          sentBy: RAVI,
          sentAt: SENT_AT,
          updatedAt: SENT_AT,
          mine: false,
        },
      },
    })
    api.on('GET', '/api/backend/cms/approvals/counts', () => ({
      status: 200,
      body: { toApprove: 1, myUnseenResults: 0 },
    }))
    await page.goto(editorUrl(NEWS))
    const pending = banner(page, 'A change is waiting for approval')
    await expect(pending).toContainText(
      'Ravi Kumar sent a request to unpublish this page on 11 Dec 2026',
    )
    await expect(pending).toContainText('nobody else can change this page')
    // An approver may review it from here.
    await expect(pending.getByRole('link', { name: 'Review' })).toHaveAttribute(
      'href',
      '/approvals/41',
    )
    await expect(titleField(page)).toHaveAttribute('readonly', '')
    await expect(button(page, 'Save')).toHaveCount(0)
    await expect(button(page, 'Unpublish')).toHaveCount(0)
    // A delete that happens now cancels the waiting change (§9.1 point 4).
    await expect(button(page, 'Delete')).toBeVisible()
  })

  test('the sender withdraws their change from the banner', async ({ page }) => {
    const pendingItem: Item = {
      ...EDITOR_VIEW,
      pendingChange: {
        id: 41,
        action: 'EDIT',
        sentBy: RAVI,
        sentAt: SENT_AT,
        updatedAt: '2026-12-11T10:30:00.000Z',
        mine: true,
      },
    }
    const backend = await editorBackend(page, { item: pendingItem, me: NEWS_EDITOR })
    const { api } = backend
    api.on('GET', '/api/backend/cms/approvals/41', () => ({ status: 200, body: detail() }))
    let withdrawn = 0
    api.on('POST', '/api/backend/cms/approvals/41/withdraw', () => {
      withdrawn++
      backend.setItem(EDITOR_VIEW)
      return { status: 200, body: change({ status: 'WITHDRAWN' }) }
    })

    await page.goto(editorUrl(NEWS))
    const pending = banner(page, 'Waiting for approval')
    await expect(pending).toContainText('(updated 11 Dec 2026')
    await expect(titleField(page)).toHaveValue('Admissions for PhD in Design 2027: dates moved')
    await pending.getByRole('button', { name: 'Withdraw' }).click()
    const dialog = page.getByRole('dialog', { name: 'Withdraw your change?' })
    await expect(dialog).toContainText(`You sent a change to “${NEWS.title}”`)
    await dialog.getByRole('button', { name: 'Withdraw' }).click()

    await expect(page.getByText('Withdrawn. The page on the website is as it was.')).toBeVisible()
    expect(withdrawn).toBe(1)
    await expect(banner(page, 'Waiting for approval')).toHaveCount(0)
    await expect(titleField(page)).toHaveValue(NEWS.title)
  })

  test('a rejection shows the comment, and the sender can start again from their change', async ({
    page,
  }) => {
    const backend = await editorBackend(page, {
      item: {
        ...EDITOR_VIEW,
        lastRejection: {
          changeId: 41,
          action: 'EDIT',
          comment: 'Say which dates moved, please.',
          sentBy: RAVI,
          reviewedBy: ASHA,
          reviewedAt: '2026-12-11T11:00:00.000Z',
        },
      },
      me: NEWS_EDITOR,
    })
    backend.api.on('GET', '/api/backend/cms/approvals/41', () => ({
      status: 200,
      body: detail({ status: 'REJECTED', comment: 'Say which dates moved, please.' }),
    }))
    await page.goto(editorUrl(NEWS))
    const rejected = banner(page, 'Asha Rao rejected your change on 11 Dec 2026')
    await expect(rejected).toContainText('Say which dates moved, please.')
    await rejected.getByRole('button', { name: 'Start from my change' }).click()
    await expect(titleField(page)).toHaveValue('Admissions for PhD in Design 2027: dates moved')
    await expect(button(page, 'Send for approval')).toBeEnabled()
  })

  test('409 CHANGE_PENDING on save is shown in the backend’s words', async ({ page }) => {
    const backend = await editorBackend(page, { item: NEWS })
    const message =
      'Ravi Kumar sent a change for this page on 2026-12-11T10:00:00.000Z. It must be approved, rejected or withdrawn first.'
    backend.onSave(() => ({
      status: 409,
      body: { statusCode: 409, message, reason: 'CHANGE_PENDING', changeId: 41 },
    }))
    await page.goto(editorUrl(NEWS))
    await titleField(page).fill('Another title')
    await button(page, 'Save').click()
    await expect(banner(page, message)).toBeVisible()
  })

  test('unpublishing a live page asks to send it for approval', async ({ page }) => {
    const { api } = await editorBackend(page, { item: EDITOR_VIEW, me: NEWS_EDITOR })
    let sent = 0
    api.on('POST', `${ITEM_PATH}/unpublish`, () => {
      sent++
      return { status: 202, body: change({ action: 'UNPUBLISH' }) }
    })
    await page.goto(editorUrl(NEWS))
    await button(page, 'Unpublish').click()
    const dialog = page.getByRole('dialog', { name: 'Send unpublishing for approval?' })
    await expect(dialog).toContainText('comes off the website once an approver approves it')
    await dialog.getByRole('button', { name: 'Send for approval' }).click()
    await expect(
      page.getByText(
        'Sent for approval. The page stays on the website until an approver approves it.',
      ),
    ).toBeVisible()
    expect(sent).toBe(1)
  })
})

test.describe('versions (§9.3)', () => {
  const versions = [
    {
      number: 3,
      source: 'RESTORED',
      restoredFromNumber: 1,
      title: NEWS.title,
      createdBy: ASHA,
      createdAt: '2026-12-11T09:00:00.000Z',
    },
    {
      number: 2,
      source: 'SAVE',
      title: 'Admissions for PhD 2027',
      createdBy: RAVI,
      createdAt: '2026-12-10T09:00:00.000Z',
    },
    { number: 1, source: 'BEFORE_CMS', title: NEWS.title, createdAt: '2026-12-01T09:00:00.000Z' },
  ]

  test('lists the versions, opens one beside the page now, and restores it', async ({ page }) => {
    const backend = await editorBackend(page, { item: NEWS })
    const { api } = backend
    api.on('GET', `${ITEM_PATH}/versions`, () => ({ status: 200, body: versions }))
    const { can: _c, pendingChange: _p, lastRejection: _r, ...old } = NEWS
    api.on('GET', `${ITEM_PATH}/versions/2`, () => ({
      status: 200,
      body: {
        ...versions[1],
        changedFromNow: ['title', 'fields.body'],
        item: {
          ...old,
          title: 'Admissions for PhD 2027',
          fields: { body: 'Older body', bodyHi: null },
        },
      },
    }))
    const restores: unknown[] = []
    api.on('POST', `${ITEM_PATH}/versions/2/restore`, ({ body }) => {
      restores.push(body)
      const restored = {
        ...NEWS,
        title: 'Admissions for PhD 2027',
        updatedAt: '2026-12-11T12:00:00.000Z',
      }
      backend.setItem(restored)
      return { status: 200, body: restored }
    })

    await page.goto(editorUrl(NEWS))
    await button(page, 'Versions').click()
    const panel = page.getByRole('region', { name: 'Versions' })
    await expect(panel.getByText('Version 3 (latest): Restored from version 1')).toBeVisible()
    await expect(panel.getByText('Version 1: Before the first CMS edit')).toBeVisible()
    await panel.getByText('Version 2: Saved').click()

    const dialog = page.getByRole('dialog', { name: /Version 2 of/ })
    await expect(dialog).toContainText('Differs in: Title, Body.')
    const title = dialog.getByRole('row', { name: 'Title (differs)' })
    await expect(title).toContainText('Admissions for PhD 2027')
    await expect(title).toContainText(NEWS.title)
    // Only what differs, unless asked for everything.
    await expect(dialog.getByRole('row', { name: 'Summary' })).toHaveCount(0)
    await dialog.getByRole('switch', { name: 'Only what differs' }).uncheck()
    await expect(dialog.getByRole('row', { name: 'Summary' })).toBeVisible()

    await dialog.getByRole('button', { name: 'Restore this version' }).click()
    const confirm = page.getByRole('dialog', { name: 'Restore version 2?' })
    await expect(confirm).toContainText('brings back the content of version 2 only')
    await expect(confirm).toContainText(`status (Published) and slug (${NEWS.slug}) stay`)
    await confirm.getByRole('button', { name: 'Restore' }).click()

    await expect(page.getByText('Version 2 restored.')).toBeVisible()
    expect(restores).toEqual([{ expectedUpdatedAt: NEWS.updatedAt }])
    await expect(titleField(page)).toHaveValue('Admissions for PhD 2027')
  })

  test('restoring a live page without approve sends it for approval', async ({ page }) => {
    const { api } = await editorBackend(page, { item: EDITOR_VIEW, me: NEWS_EDITOR })
    api.on('GET', `${ITEM_PATH}/versions`, () => ({ status: 200, body: versions }))
    api.on('GET', `${ITEM_PATH}/versions/2`, () => ({
      status: 200,
      body: { ...versions[1], changedFromNow: ['title'], item: { ...NEWS, title: 'Older' } },
    }))
    api.on('POST', `${ITEM_PATH}/versions/2/restore`, () => ({ status: 202, body: change() }))
    await page.goto(editorUrl(NEWS))
    await button(page, 'Versions').click()
    await page.getByRole('region', { name: 'Versions' }).getByText('Version 2: Saved').click()
    await page.getByRole('button', { name: 'Restore this version' }).click()
    const confirm = page.getByRole('dialog', { name: 'Restore version 2?' })
    await expect(confirm).toContainText('sent for approval')
    await confirm.getByRole('button', { name: 'Send for approval' }).click()
    await expect(
      page.getByText('Sent for approval. Your change goes live once an approver approves it.'),
    ).toBeVisible()
  })
})

test.describe('/approvals', () => {
  async function approvalsBackend(page: Page, me = SUPER_ADMIN) {
    const backend = await editorBackend(page, { item: NEWS, me })
    const { api } = backend
    const counts = { toApprove: 1, myUnseenResults: 0 }
    api.on('GET', '/api/backend/cms/approvals/counts', () => ({ status: 200, body: counts }))
    api.on('GET', '/api/backend/cms/content-types/news/form', () => ({
      status: 200,
      body: fixture('form-news.json'),
    }))
    return { ...backend, counts }
  }

  test('the menu badge, then approve a change seen beside the live page', async ({ page }) => {
    const { api, counts } = await approvalsBackend(page)
    let waiting = [change()]
    api.on('GET', '/api/backend/cms/approvals', ({ query }) => ({
      status: 200,
      body: {
        items: query.get('view') === 'to-approve' ? waiting : [],
        pagination: { page: 1, limit: 20, total: waiting.length, totalPages: 1 },
      },
    }))
    api.on('GET', '/api/backend/cms/approvals/41', () => ({ status: 200, body: detail() }))
    let approved = 0
    api.on('POST', '/api/backend/cms/approvals/41/approve', () => {
      approved++
      waiting = []
      counts.toApprove = 0
      return { status: 200, body: detail({ status: 'APPROVED' }) }
    })

    await page.goto('/')
    const nav = page.getByRole('navigation', { name: 'Main' })
    await expect(nav.getByLabel('1 to approve')).toBeVisible()
    await nav.getByRole('link', { name: /Approvals/ }).click()

    await expect(page.getByRole('tab', { name: /To approve/ })).toHaveAttribute(
      'aria-selected',
      'true',
    )
    await page.getByRole('link', { name: new RegExp(NEWS.title) }).click()

    await expect(page.getByRole('heading', { level: 1 })).toHaveText(`Change to “${NEWS.title}”`)
    const title = page.getByRole('row', { name: 'Title (differs)' })
    await expect(title.getByRole('cell').first()).toContainText(NEWS.title)
    await expect(title.getByRole('cell').last()).toContainText(
      'Admissions for PhD in Design 2027: dates moved',
    )
    await expect(page.getByRole('columnheader', { name: 'The page now' })).toBeVisible()
    await expect(page.getByRole('columnheader', { name: 'Proposed' })).toBeVisible()

    await button(page, 'Approve').click()
    await page
      .getByRole('dialog', { name: 'Approve this change?' })
      .getByRole('button', {
        name: 'Approve',
      })
      .click()
    await expect(page.getByText(`Approved. The change to “${NEWS.title}” is live.`)).toBeVisible()
    expect(approved).toBe(1)
    await expect(page).toHaveURL(/\/approvals$/)
    await expect(page.getByText('Nothing is waiting for your approval.')).toBeVisible()
    await expect(nav.getByLabel('1 to approve')).toHaveCount(0)
  })

  test('a change that no longer passes the checks lists why and suggests rejecting', async ({
    page,
  }) => {
    const { api } = await approvalsBackend(page)
    api.on('GET', '/api/backend/cms/approvals/41', () => ({ status: 200, body: detail() }))
    api.on('POST', '/api/backend/cms/approvals/41/approve', () => ({
      status: 400,
      body: { statusCode: 400, message: ['sections[0].blocks[1].itemId: item 77 was deleted'] },
    }))
    const rejections: unknown[] = []
    api.on('POST', '/api/backend/cms/approvals/41/reject', ({ body }) => {
      rejections.push(body)
      return { status: 200, body: change({ status: 'REJECTED' }) }
    })
    api.on('GET', '/api/backend/cms/approvals', () => ({
      status: 200,
      body: { items: [], pagination: { page: 1, limit: 20, total: 0, totalPages: 0 } },
    }))

    await page.goto('/approvals/41')
    await button(page, 'Approve').click()
    await page.getByRole('dialog').getByRole('button', { name: 'Approve' }).click()
    const failed = banner(page, 'This change no longer passes the checks')
    await expect(failed).toContainText('sections[0].blocks[1].itemId: item 77 was deleted')
    await expect(failed).toContainText('Reject it with a comment saying what to fix')

    await failed.getByRole('button', { name: 'Reject with a comment' }).click()
    const dialog = page.getByRole('dialog', { name: 'Reject this change?' })
    // The comment is required.
    await dialog.getByRole('button', { name: 'Reject' }).click()
    await expect(dialog.getByText('Write what the sender should change.')).toBeVisible()
    expect(rejections).toEqual([])
    await dialog.getByRole('textbox', { name: 'Comment' }).fill('The linked page was deleted.')
    await dialog.getByRole('button', { name: 'Reject' }).click()
    await expect(
      page.getByText('Rejected. Ravi Kumar sees your comment and can send it again.'),
    ).toBeVisible()
    expect(rejections).toEqual([{ comment: 'The linked page was deleted.' }])
    await expect(page).toHaveURL(/\/approvals$/)
  })

  test('My changes: status, comment and withdraw; no To approve tab without approve', async ({
    page,
  }) => {
    const { api, counts } = await approvalsBackend(page, NEWS_EDITOR)
    counts.toApprove = 0
    counts.myUnseenResults = 1
    let mine: Change[] = [
      change({ id: 42 }),
      change({
        id: 40,
        status: 'REJECTED',
        comment: 'Say which dates moved, please.',
        reviewedBy: ASHA,
        reviewedAt: '2026-12-10T11:00:00.000Z',
        seen: false,
      }),
    ]
    const views: string[] = []
    api.on('GET', '/api/backend/cms/approvals', ({ query }) => {
      views.push(query.get('view') ?? '')
      // Opening "mine" marks results as seen (§9.3).
      counts.myUnseenResults = 0
      return {
        status: 200,
        body: {
          items: mine,
          pagination: { page: 1, limit: 20, total: mine.length, totalPages: 1 },
        },
      }
    })
    api.on('POST', '/api/backend/cms/approvals/42/withdraw', () => {
      mine = mine.map((c) => (c.id === 42 ? { ...c, status: 'WITHDRAWN' } : c))
      return { status: 200, body: change({ id: 42, status: 'WITHDRAWN' }) }
    })

    await page.goto('/approvals')
    const nav = page.getByRole('navigation', { name: 'Main' })
    await expect(page.getByRole('tab')).toHaveCount(0)
    const rejected = page.getByRole('listitem').filter({ hasText: 'Rejected' })
    await expect(rejected).toContainText('Comment: “Say which dates moved, please.”')
    expect(new Set(views)).toEqual(new Set(['mine']))
    await expect(rejected).toContainText('Rejected by Asha Rao')
    await expect(rejected.getByText('New', { exact: true })).toBeVisible()
    await expect(nav.getByLabel('1 new results')).toHaveCount(0)

    const waiting = page.getByRole('listitem').filter({ hasText: 'Waiting' })
    await waiting.getByRole('button', { name: 'Withdraw' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Withdraw' }).click()
    await expect(page.getByText('Withdrawn. The page on the website is as it was.')).toBeVisible()
    await expect(page.getByRole('listitem').filter({ hasText: 'Withdrawn' })).toBeVisible()
  })
})

test.describe('the approval switch (§5.3)', () => {
  test('a Super Admin turns approval on, after reading what it does', async ({ page }) => {
    const { api } = await editorBackend(page, { item: NEWS })
    let required = false
    const puts: unknown[] = []
    api.on('GET', '/api/backend/cms/settings/approval', () => ({ status: 200, body: { required } }))
    api.on('PUT', '/api/backend/cms/settings/approval', ({ body }) => {
      puts.push(body)
      required = (body as { required: boolean }).required
      return { status: 200, body: { required } }
    })
    await page.goto('/')
    await page
      .getByRole('navigation', { name: 'Main' })
      .getByRole('link', { name: 'Approval setting' })
      .click()
    await expect(page.getByText('Changes already waiting stay')).toBeVisible()
    // The switch waits for the confirm before it moves.
    await page.getByRole('switch', { name: 'Approval is off' }).click()
    const dialog = page.getByRole('dialog', { name: 'Turn approval on?' })
    await dialog.getByRole('button', { name: 'Turn on' }).click()
    await expect(page.getByText('Approval is on.')).toBeVisible()
    expect(puts).toEqual([{ required: true }])
    await expect(page.getByRole('switch', { name: 'Approval is on' })).toBeChecked()
  })

  test('nobody else sees it', async ({ page }) => {
    await editorBackend(page, { item: NEWS, me: NEWS_EDITOR })
    await page.goto('/')
    await expect(
      page
        .getByRole('navigation', { name: 'Main' })
        .getByRole('link', { name: 'Approval setting' }),
    ).toHaveCount(0)
    await page.goto('/settings/approval')
    await expect(page.getByRole('heading', { name: "You don't have permission" })).toBeVisible()
  })
})
