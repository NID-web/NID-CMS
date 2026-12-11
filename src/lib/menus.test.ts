import { describe, expect, it } from 'vitest'
import {
  addPage,
  describeProblems,
  indent,
  indentBlocked,
  isLive,
  menuProblems,
  menuRows,
  moveRow,
  outdent,
  removeRow,
  sameMenu,
  saveBody,
  setVisible,
  type Menu,
  type MenuItem,
  type MenuRow,
} from './menus'

const item = (id: number, children: MenuItem[] = [], over: Partial<MenuItem> = {}): MenuItem => ({
  contentItemId: id,
  title: `Page ${id}`,
  slug: `page-${id}`,
  contentTypeKey: 'static',
  status: 'PUBLISHED',
  deleted: false,
  visible: true,
  children,
  ...over,
})

const menu = (items: MenuItem[]): Menu => ({ key: 'header', name: 'Header', revision: 'r1', items })

/** The tree as ids: [1, [2, 3], 4] reads "1 with 2 and 3 under it, then 4". */
const shape = (rows: MenuRow[]) =>
  rows.map((r) =>
    r.children.length ? [r.contentItemId, r.children.map((c) => c.contentItemId)] : r.contentItemId,
  )

const rows = menuRows(menu([item(1, [item(2), item(3)]), item(4), item(5)]))

describe('menuRows and saveBody', () => {
  it('round-trips the tree, keeping only what PUT takes', () => {
    expect(saveBody('r1', rows)).toEqual({
      revision: 'r1',
      items: [
        {
          contentItemId: 1,
          visible: true,
          children: [
            { contentItemId: 2, visible: true },
            { contentItemId: 3, visible: true },
          ],
        },
        { contentItemId: 4, visible: true, children: [] },
        { contentItemId: 5, visible: true, children: [] },
      ],
    })
  })

  it('lifts a third level to the second rather than lose it', () => {
    expect(shape(menuRows(menu([item(1, [item(2, [item(3)])])])))).toEqual([[1, [2, 3]]])
  })
})

describe('indent', () => {
  it('puts a top item under the one above it, at the end', () => {
    expect(shape(indent(rows, { top: 1 }))).toEqual([[1, [2, 3, 4]], 5])
    expect(shape(indent(rows, { top: 2 }))).toEqual([
      [1, [2, 3]],
      [4, [5]],
    ])
  })

  it('keeps menus to two levels', () => {
    // A page under a top item can't go deeper.
    expect(indentBlocked(rows, { top: 0, child: 1 }, false)).toMatch(/two levels/)
    // A top item with pages under it would push them to a third level.
    expect(indentBlocked(rows, { top: 2 }, false)).toBeNull()
    const withChildren = menuRows(menu([item(1), item(4, [item(5)])]))
    expect(indentBlocked(withChildren, { top: 1 }, false)).toMatch(/pages under it/)
    expect(shape(indent(withChildren, { top: 1 }))).toEqual([1, [4, [5]]])
  })

  it('has nothing to go under for the first item, and never in a flat menu', () => {
    expect(indentBlocked(rows, { top: 0 }, false)).toMatch(/no item above/)
    expect(indentBlocked(rows, { top: 1 }, true)).toMatch(/one level/)
    expect(shape(indent(rows, { top: 1 }, true))).toEqual(shape(rows))
  })
})

describe('outdent', () => {
  it('makes the page the next top item, and the pages below it follow it', () => {
    expect(shape(outdent(rows, { top: 0, child: 0 }))).toEqual([1, [2, [3]], 4, 5])
    expect(shape(outdent(rows, { top: 0, child: 1 }))).toEqual([[1, [2]], 3, 4, 5])
  })

  it('undoes an indent', () => {
    expect(shape(outdent(indent(rows, { top: 1 }), { top: 0, child: 2 }))).toEqual(shape(rows))
  })
})

describe('moving, hiding, removing, adding', () => {
  it('reorders among siblings only', () => {
    expect(shape(moveRow(rows, { top: 2 }, 0))).toEqual([5, [1, [2, 3]], 4])
    expect(shape(moveRow(rows, { top: 0, child: 0 }, 1))).toEqual([[1, [3, 2]], 4, 5])
    expect(shape(moveRow(rows, { top: 0 }, -1))).toEqual(shape(rows))
  })

  it('hides one row', () => {
    const hidden = setVisible(rows, { top: 0, child: 1 }, false)
    expect(hidden[0].visible).toBe(true)
    expect(hidden[0].children.map((c) => c.visible)).toEqual([true, false])
  })

  it('removing a top item keeps its pages, in its place', () => {
    expect(shape(removeRow(rows, { top: 0 }))).toEqual([2, 3, 4, 5])
    expect(shape(removeRow(rows, { top: 0, child: 0 }))).toEqual([[1, [3]], 4, 5])
  })

  it('adds a page at the end, shown, with its status', () => {
    const added = addPage(rows, {
      id: 9,
      title: 'Hidden test',
      slug: 'hidden-test',
      contentTypeKey: 'static',
      status: 'DRAFT',
      deleted: false,
    })
    expect(shape(added)).toEqual([[1, [2, 3]], 4, 5, 9])
    expect(added[3]).toMatchObject({ visible: true, status: 'DRAFT', title: 'Hidden test' })
    expect(isLive(added[3])).toBe(false)
  })

  it('compares trees by what they would save', () => {
    expect(sameMenu(rows, menuRows(menu([item(1, [item(2), item(3)]), item(4), item(5)])))).toBe(
      true,
    )
    expect(sameMenu(rows, setVisible(rows, { top: 1 }, false))).toBe(false)
  })
})

describe('describeProblems', () => {
  it('names the pages the 400 points at', () => {
    expect(
      describeProblems(
        [
          'items[0].children[1]: page 3 is deleted; remove it from the menu',
          'items[2]: page 5 not found',
          'A menu can have at most 300 items',
        ],
        rows,
      ),
    ).toEqual([
      '“Page 3”: page 3 is deleted; remove it from the menu',
      '“Page 5”: page 5 not found',
      'A menu can have at most 300 items',
    ])
  })
})

describe('menuProblems', () => {
  it('a page with pages under it may be in the menu once; a page without may repeat', () => {
    // The header's "Shifting Paradigms" is under two headings today (§10.2).
    expect(menuProblems(menuRows(menu([item(1, [item(9)]), item(2, [item(9)])])))).toEqual([])
    expect(menuProblems(menuRows(menu([item(1, [item(2)]), item(3, [item(1)])])))).toEqual([
      '“Page 1” has pages under it, so it can be in this menu only once; it is there 2 times.',
    ])
    expect(menuProblems(menuRows(menu([item(1, [item(2)]), item(1)])))).toHaveLength(1)
  })
})
