import { describe, expect, it } from 'vitest'
import {
  buildCatalog,
  catalogFromCodes,
  columnSelection,
  CONTENT_ACTIONS,
  lockedPermissions,
  rowSelection,
  toggleCode,
  toggleColumn,
  toggleRow,
  type Permission,
} from './permissions'

// As GET /cms/permissions answers: ordered by code, content descriptions
// "<Display name>: <action>" (the backend's permission-catalog.ts).
const content = (key: string, name: string): Permission[] =>
  CONTENT_ACTIONS.map((action) => ({
    code: `content.${key}.${action}`,
    module: `content.${key}`,
    action,
    description: `${name}: ${action}`,
  }))

const system = (code: string, description: string): Permission => {
  const [module, action] = code.split('.')
  return { code, module, action, description }
}

const PERMISSIONS: Permission[] = [
  system('audit.view', 'View the activity log'),
  ...content('news', 'News'),
  ...content('static', 'Static Page'),
  system('media.upload', 'Upload files to the media library'),
  system('roles.manage', 'Create and edit roles'),
  system('users.manage', 'Add, edit and deactivate CMS users'),
]

const catalog = buildCatalog(PERMISSIONS)
const [news, staticPage] = catalog.content

describe('buildCatalog', () => {
  it('makes one row per content type, named from the descriptions', () => {
    expect(catalog.content.map((row) => row.label)).toEqual(['News', 'Static Page'])
    expect(news.codes).toEqual({
      view: 'content.news.view',
      create: 'content.news.create',
      edit: 'content.news.edit',
      submit: 'content.news.submit',
      approve: 'content.news.approve',
      delete: 'content.news.delete',
    })
  })

  it('lists system permissions in area order, by description', () => {
    expect(catalog.system).toEqual([
      { code: 'media.upload', label: 'Upload files to the media library' },
      { code: 'users.manage', label: 'Add, edit and deactivate CMS users' },
      { code: 'roles.manage', label: 'Create and edit roles' },
      { code: 'audit.view', label: 'View the activity log' },
    ])
  })
})

describe('the matrix', () => {
  it('a row toggle turns on every action for that content type only', () => {
    const codes = toggleRow([], news, true)
    expect(codes).toEqual([
      'content.news.approve',
      'content.news.create',
      'content.news.delete',
      'content.news.edit',
      'content.news.submit',
      'content.news.view',
    ])
    expect(rowSelection(news, new Set(codes))).toBe('all')
    expect(rowSelection(staticPage, new Set(codes))).toBe('none')
  })

  it('a column toggle turns one action on for every content type', () => {
    const codes = toggleColumn(['media.upload'], catalog.content, 'approve', true)
    expect(codes).toEqual(['content.news.approve', 'content.static.approve', 'media.upload'])
    expect(columnSelection(catalog.content, 'approve', new Set(codes))).toBe('all')
    expect(columnSelection(catalog.content, 'edit', new Set(codes))).toBe('none')
  })

  it('turning a row or column off removes only its codes', () => {
    const everything = toggleRow(toggleRow([], news, true), staticPage, true)
    const withoutNews = toggleRow([...everything, 'audit.view'], news, false)
    expect(withoutNews.filter((code) => code.startsWith('content.news.'))).toEqual([])
    expect(withoutNews).toContain('audit.view')
    expect(rowSelection(staticPage, new Set(withoutNews))).toBe('all')

    const withoutDelete = toggleColumn(everything, catalog.content, 'delete', false)
    expect(withoutDelete).not.toContain('content.news.delete')
    expect(withoutDelete).not.toContain('content.static.delete')
    expect(withoutDelete).toContain('content.news.edit')
  })

  it('a partly chosen row or column shows as "some"', () => {
    const codes = toggleCode([], 'content.news.edit', true)
    expect(rowSelection(news, new Set(codes))).toBe('some')
    expect(columnSelection(catalog.content, 'edit', new Set(codes))).toBe('some')
  })

  it('a single box toggles one code, with no duplicates', () => {
    const once = toggleCode([], 'content.news.view', true)
    expect(toggleCode(once, 'content.news.view', true)).toEqual(['content.news.view'])
    expect(toggleCode(once, 'content.news.view', false)).toEqual([])
  })

  it('keeps codes the catalog doesn’t know, for the backend to judge', () => {
    expect(toggleRow(['content.retired.view'], news, false)).toEqual(['content.retired.view'])
  })
})

describe('catalogFromCodes', () => {
  it('builds a read-only view from a role’s own codes', () => {
    const fromCodes = catalogFromCodes([
      'content.regulatory_document.edit',
      'content.regulatory_document.view',
      'users.manage',
    ])
    expect(fromCodes.content).toEqual([
      {
        type: 'regulatory_document',
        label: 'Regulatory document',
        codes: {
          edit: 'content.regulatory_document.edit',
          view: 'content.regulatory_document.view',
        },
      },
    ])
    expect(fromCodes.system).toEqual([{ code: 'users.manage', label: 'users.manage' }])
  })
})

describe('lockedPermissions (§11 item 4)', () => {
  it('locks users.manage and roles.manage for anyone but a Super Admin', () => {
    expect([...lockedPermissions({ isSuperAdmin: false })].sort()).toEqual([
      'roles.manage',
      'users.manage',
    ])
  })

  it('locks nothing for a Super Admin', () => {
    expect(lockedPermissions({ isSuperAdmin: true }).size).toBe(0)
  })
})
