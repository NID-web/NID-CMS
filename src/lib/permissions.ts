import type { components } from '@/lib/api/schema'

export type Permission = components['schemas']['PermissionDto']

// cms-access-and-workflow.md §4 "Permissions (fixed, from code)": every content
// type gets content.<type>.<action> for these six actions, plus a short list of
// system areas. The role editor shows the first as a matrix and the rest as a
// checklist.

export const CONTENT_ACTIONS = ['view', 'create', 'edit', 'submit', 'approve', 'delete'] as const
export type ContentAction = (typeof CONTENT_ACTIONS)[number]

export const ACTION_LABEL: Record<ContentAction, string> = {
  view: 'View',
  create: 'Create',
  edit: 'Edit',
  submit: 'Submit',
  approve: 'Approve',
  delete: 'Delete',
}

/** One content type: its permission code for each action it has. */
export interface ContentRow {
  type: string
  label: string
  codes: Partial<Record<ContentAction, string>>
}

export interface SystemPermission {
  code: string
  label: string
}

export interface PermissionCatalog {
  content: ContentRow[]
  system: SystemPermission[]
}

/** The order BUILD-PROMPTS.md prompt 5 lists the system areas in; unknown ones go last. */
const SYSTEM_ORDER = [
  'media',
  'taxonomies',
  'navigation',
  'site',
  'users',
  'roles',
  'departments',
  'audit',
]

const CONTENT_PREFIX = 'content.'

const isContentAction = (action: string): action is ContentAction =>
  (CONTENT_ACTIONS as readonly string[]).includes(action)

/** "regulatory_document" → "Regulatory document", when there's no description to name it. */
function humanize(key: string): string {
  const words = key.replace(/[_-]+/g, ' ').trim()
  return words.charAt(0).toUpperCase() + words.slice(1)
}

/**
 * Splits GET /cms/permissions into the matrix and the checklist. A content
 * type's name comes from its permissions' descriptions ("Static Page: view").
 */
export function buildCatalog(permissions: readonly Permission[]): PermissionCatalog {
  const rows = new Map<string, ContentRow>()
  const system: (SystemPermission & { module: string })[] = []

  for (const permission of permissions) {
    if (permission.module.startsWith(CONTENT_PREFIX) && isContentAction(permission.action)) {
      const type = permission.module.slice(CONTENT_PREFIX.length)
      let row = rows.get(type)
      if (!row) {
        const named = permission.description?.lastIndexOf(': ') ?? -1
        const label = named > 0 ? permission.description!.slice(0, named) : humanize(type)
        row = { type, label, codes: {} }
        rows.set(type, row)
      }
      row.codes[permission.action] = permission.code
    } else {
      system.push({
        code: permission.code,
        label: permission.description ?? permission.code,
        module: permission.module,
      })
    }
  }

  const rank = (module: string) => {
    const index = SYSTEM_ORDER.indexOf(module)
    return index === -1 ? SYSTEM_ORDER.length : index
  }
  return {
    content: [...rows.values()].sort((a, b) => a.label.localeCompare(b.label)),
    system: system
      .sort((a, b) => rank(a.module) - rank(b.module) || a.code.localeCompare(b.code))
      .map(({ code, label }) => ({ code, label })),
  }
}

/**
 * Someone with users.manage but not roles.manage may read a role but not
 * GET /cms/permissions, so their read-only view is built from the role's own
 * codes, without the backend's descriptions.
 */
export function catalogFromCodes(codes: readonly string[]): PermissionCatalog {
  return buildCatalog(
    codes.map((code) => {
      const dot = code.lastIndexOf('.')
      return { code, module: code.slice(0, dot), action: code.slice(dot + 1), description: null }
    }),
  )
}

export type Selection = 'all' | 'some' | 'none'

function selectionOf(codes: readonly string[], selected: ReadonlySet<string>): Selection {
  const on = codes.filter((code) => selected.has(code)).length
  return on === 0 ? 'none' : on === codes.length ? 'all' : 'some'
}

const rowCodes = (row: ContentRow) =>
  CONTENT_ACTIONS.flatMap((action) => (row.codes[action] ? [row.codes[action]] : []))

const columnCodes = (rows: readonly ContentRow[], action: ContentAction) =>
  rows.flatMap((row) => (row.codes[action] ? [row.codes[action]] : []))

export const rowSelection = (row: ContentRow, selected: ReadonlySet<string>) =>
  selectionOf(rowCodes(row), selected)

export const columnSelection = (
  rows: readonly ContentRow[],
  action: ContentAction,
  selected: ReadonlySet<string>,
) => selectionOf(columnCodes(rows, action), selected)

/**
 * Turns `codes` on or off in `selected`. Codes the catalog doesn't know (say,
 * one removed from the backend since the role was saved) are left alone, so
 * the backend, not the CMS, decides what to do with them.
 */
function setCodes(selected: readonly string[], codes: readonly string[], on: boolean): string[] {
  const next = new Set(selected)
  for (const code of codes) {
    if (on) next.add(code)
    else next.delete(code)
  }
  return [...next].sort()
}

export const toggleCode = (selected: readonly string[], code: string, on: boolean) =>
  setCodes(selected, [code], on)

/** A row's "select all": every action for one content type. */
export const toggleRow = (selected: readonly string[], row: ContentRow, on: boolean) =>
  setCodes(selected, rowCodes(row), on)

/** A column's "select all": one action for every content type. */
export const toggleColumn = (
  selected: readonly string[],
  rows: readonly ContentRow[],
  action: ContentAction,
  on: boolean,
) => setCodes(selected, columnCodes(rows, action), on)

/**
 * cms-access-and-workflow.md §11 item 4 (still open): until NID confirms who
 * manages users, only Super Admins should hold users.manage. roles.manage goes
 * with it, since it could add users.manage to a role its holder has. The
 * backend doesn't enforce this yet: it is a display rule, so the role editor
 * stops a non-Super Admin ticking them by accident, not on purpose.
 */
export const SUPER_ADMIN_ONLY = new Set(['users.manage', 'roles.manage'])

/** The system permissions this user may not tick or untick in the role editor. */
export function lockedPermissions(me: { isSuperAdmin: boolean }): ReadonlySet<string> {
  return me.isSuperAdmin ? new Set() : SUPER_ADMIN_ONLY
}
