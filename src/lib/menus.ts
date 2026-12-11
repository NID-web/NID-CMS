// The menu editor's tree (cms-guide.md §10.2 "Menus"): GET gives the whole
// menu, the CMS edits it here, and PUT sends the whole tree back. Every
// operation returns a new tree; the screen keeps the result in state.

import type { components } from '@/lib/api/schema'
import { keyed, type Keyed } from '@/lib/keys'

type Schemas = components['schemas']
export type Menu = Schemas['CmsMenuDto']
export type MenuItem = Schemas['CmsMenuItemDto']
export type MenuSummary = Schemas['CmsMenuSummaryDto']
export type SaveMenu = Schemas['SaveMenuDto']
type PageRef = Schemas['ContentItemRefDto']

/** One page in the menu, as the editor holds it. */
export type MenuNode = Keyed<{
  contentItemId: number
  title: string
  slug: string
  contentTypeKey: string
  status: MenuItem['status']
  deleted: boolean
  visible: boolean
}>

/** A top item and the pages under it. §10.1 point 3: at most two levels. */
export type MenuRow = MenuNode & { children: MenuNode[] }

/** Where a row is: a top item, or a page under one. */
export type MenuPath = { top: number; child?: number }

// §10.2 "Checks": the backend's limit, so "Add" stops before a refused save.
export const MAX_MENU_ITEMS = 300

// §10.1 point 3: "The footer stays flat."
export const isFlatMenu = (key: string) => key === 'footer'

function node(item: Omit<MenuItem, 'children'>): MenuNode {
  return keyed({
    contentItemId: item.contentItemId,
    title: item.title,
    slug: item.slug,
    contentTypeKey: item.contentTypeKey,
    status: item.status,
    deleted: item.deleted,
    visible: item.visible,
  })
}

/** GET's tree as the editor's rows. A third level (none today) is lifted to the second. */
export function menuRows(menu: Menu): MenuRow[] {
  const below = (item: MenuItem): MenuItem[] =>
    item.children.flatMap((child) => [child, ...below(child)])
  return menu.items.map((item) => ({ ...node(item), children: below(item).map(node) }))
}

/** PUT's body: the rows in order, with what the API keeps (§10.2). */
export function saveBody(revision: string, rows: readonly MenuRow[]): SaveMenu {
  return {
    revision,
    items: rows.map((row) => ({
      contentItemId: row.contentItemId,
      visible: row.visible,
      children: row.children.map((child) => ({
        contentItemId: child.contentItemId,
        visible: child.visible,
      })),
    })),
  }
}

/** Whether two trees would save the same. */
export function sameMenu(a: readonly MenuRow[], b: readonly MenuRow[]): boolean {
  return JSON.stringify(saveBody('', a).items) === JSON.stringify(saveBody('', b).items)
}

export const countItems = (rows: readonly MenuRow[]) =>
  rows.reduce((n, row) => n + 1 + row.children.length, 0)

/** A page from the content picker, as a new top item at the end, shown. */
export function addPage(rows: readonly MenuRow[], page: PageRef): MenuRow[] {
  return [...rows, { ...node({ ...page, contentItemId: page.id, visible: true }), children: [] }]
}

function move<T>(list: readonly T[], from: number, to: number): T[] {
  if (to < 0 || to >= list.length || from === to) return [...list]
  const next = [...list]
  const [row] = next.splice(from, 1)
  next.splice(to, 0, row)
  return next
}

/** Reorders a row among its siblings (drag, or the up and down buttons). */
export function moveRow(rows: readonly MenuRow[], at: MenuPath, to: number): MenuRow[] {
  if (at.child === undefined) return move(rows, at.top, to)
  const child = at.child
  return rows.map((row, i) =>
    i === at.top ? { ...row, children: move(row.children, child, to) } : row,
  )
}

/**
 * Why a row can't go under the one above it, or null if it can. Only top
 * items move in, and only those with nothing under them: their pages would
 * otherwise be a third level (§10.1 point 3).
 */
export function indentBlocked(
  rows: readonly MenuRow[],
  at: MenuPath,
  flat: boolean,
): string | null {
  if (flat) return 'This menu has one level.'
  if (at.child !== undefined) return 'Menus have at most two levels.'
  if (at.top === 0) return 'There is no item above it to go under.'
  if (rows[at.top].children.length > 0) {
    return 'It has pages under it: menus have at most two levels.'
  }
  return null
}

/** The top item goes under the one above it, as its last page. */
export function indent(rows: readonly MenuRow[], at: MenuPath, flat = false): MenuRow[] {
  if (indentBlocked(rows, at, flat)) return [...rows]
  const { children: _none, ...moving } = rows[at.top]
  return rows.flatMap((row, i) => {
    if (i === at.top) return []
    if (i === at.top - 1) return [{ ...row, children: [...row.children, moving] }]
    return [row]
  })
}

/**
 * The page comes out from under its top item and becomes the top item right
 * after it. The pages that were below it follow it, so the order read down
 * the screen doesn't change.
 */
export function outdent(rows: readonly MenuRow[], at: MenuPath): MenuRow[] {
  if (at.child === undefined) return [...rows]
  const child = at.child
  return rows.flatMap((row, i) => {
    if (i !== at.top) return [row]
    const moving = row.children[child]
    return [
      { ...row, children: row.children.slice(0, child) },
      { ...moving, children: row.children.slice(child + 1) },
    ]
  })
}

/**
 * Shows or hides one row. Hiding a top item doesn't hide its pages: the
 * website shows the visible ones as top items instead (the backend's
 * navigation.service.ts buildTree; see parentGone).
 */
export function setVisible(rows: readonly MenuRow[], at: MenuPath, visible: boolean): MenuRow[] {
  return rows.map((row, i) => {
    if (i !== at.top) return row
    if (at.child === undefined) return { ...row, visible }
    return {
      ...row,
      children: row.children.map((c, j) => (j === at.child ? { ...c, visible } : c)),
    }
  })
}

/**
 * Removes a row. A top item's pages stay in the menu, as top items in its
 * place: removing one link shouldn't silently take others with it.
 */
export function removeRow(rows: readonly MenuRow[], at: MenuPath): MenuRow[] {
  return rows.flatMap((row, i) => {
    if (i !== at.top) return [row]
    if (at.child === undefined) return row.children.map((c) => ({ ...c, children: [] }))
    return [{ ...row, children: row.children.filter((_, j) => j !== at.child) }]
  })
}

/** The row at a path. */
export function rowAt(rows: readonly MenuRow[], at: MenuPath): MenuNode | undefined {
  const top = rows[at.top]
  return at.child === undefined ? top : top?.children[at.child]
}

// cms-guide.md §10.2: the website shows only pages that are live; the CMS
// marks the others "not live". The menu row has no expiry date, so a
// published page that has expired still reads as live here.
export const isLive = (page: Pick<MenuNode, 'status' | 'deleted'>) =>
  page.status === 'PUBLISHED' && !page.deleted

/**
 * Whether the website moves this top item's pages up to the top level: it
 * does when the item itself isn't shown (hidden, or its page not live), so
 * they stay reachable (navigation.service.ts buildTree).
 */
export const parentGone = (row: Pick<MenuNode, 'visible' | 'status' | 'deleted'>) =>
  !row.visible || !isLive(row)

/**
 * The 400's messages (§10.2 "Checks: 400 with the list") with each
 * `items[i].children[j]` named by the page it points at in the tree as sent.
 */
export function describeProblems(messages: readonly string[], sent: readonly MenuRow[]): string[] {
  return messages.map((message) => {
    const match = /^items\[(\d+)\](?:\.children\[(\d+)\])?:?\s*/.exec(message)
    if (!match) return message
    const at = {
      top: Number(match[1]),
      child: match[2] === undefined ? undefined : Number(match[2]),
    }
    const page = rowAt(sent, at)
    return page ? `“${page.title}”: ${message.slice(match[0].length)}` : message
  })
}

/**
 * §10.2 "Checks": "a page that has items under it appears only once in that
 * menu" (the table stores the parent as a page). Said before sending, in the
 * same list the backend's 400 goes to; the backend checks again.
 */
export function menuProblems(rows: readonly MenuRow[]): string[] {
  const times = new Map<number, number>()
  for (const page of rows.flatMap((r) => [r, ...r.children]))
    times.set(page.contentItemId, (times.get(page.contentItemId) ?? 0) + 1)
  return rows
    .filter((r) => r.children.length > 0 && (times.get(r.contentItemId) ?? 0) > 1)
    .map(
      (r) =>
        `“${r.title}” has pages under it, so it can be in this menu only once; it is there ${times.get(r.contentItemId)} times.`,
    )
}

/** §10.2 "Two admins at once": 409 with reason MENU_CHANGED. */
export const isMenuChanged = (body: unknown) =>
  !!body && typeof body === 'object' && (body as { reason?: unknown }).reason === 'MENU_CHANGED'

// §10.2: the wording when another admin saved first.
export const MENU_CHANGED_MESSAGE = 'Someone else changed this menu. Reload it.'
