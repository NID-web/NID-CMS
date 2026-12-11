'use client'

import FormatIndentDecrease from '@mui/icons-material/FormatIndentDecrease'
import FormatIndentIncrease from '@mui/icons-material/FormatIndentIncrease'
import ArrowDownwardOutlined from '@mui/icons-material/ArrowDownwardOutlined'
import ArrowUpwardOutlined from '@mui/icons-material/ArrowUpwardOutlined'
import DeleteOutlineOutlined from '@mui/icons-material/DeleteOutlineOutlined'
import VisibilityOffOutlined from '@mui/icons-material/VisibilityOffOutlined'
import VisibilityOutlined from '@mui/icons-material/VisibilityOutlined'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Chip from '@mui/material/Chip'
import IconButton from '@mui/material/IconButton'
import Link from '@mui/material/Link'
import Stack from '@mui/material/Stack'
import Tab from '@mui/material/Tab'
import Tabs from '@mui/material/Tabs'
import Tooltip from '@mui/material/Tooltip'
import Typography from '@mui/material/Typography'
import { useQueryClient } from '@tanstack/react-query'
import NextLink from 'next/link'
import { useMemo, useState, type ReactNode } from 'react'
import { AnyPagePicker } from '@/components/content/AnyPagePicker'
import { DragHandle } from '@/components/editor/inputs'
import { useDragSort } from '@/components/editor/useDragSort'
import { useLeaveGuard } from '@/components/editor/useLeaveGuard'
import { requirePermission } from '@/components/session'
import { ErrorNotice, Loading, Notice, PageHeader, Panel } from '@/components/ui'
import { ApiError, bodyMessage, cms } from '@/lib/api/client'
import { CONTENT_ITEMS_KEY, MENUS_KEY } from '@/lib/api/query-keys'
import { contentItemHref } from '@/lib/content-links'
import { STATUS_LABEL } from '@/lib/content-list'
import { describeError } from '@/lib/errors'
import {
  addPage,
  countItems,
  describeProblems,
  menuProblems,
  indent,
  indentBlocked,
  isFlatMenu,
  isLive,
  isMenuChanged,
  MAX_MENU_ITEMS,
  MENU_CHANGED_MESSAGE,
  menuRows,
  parentGone,
  moveRow,
  outdent,
  removeRow,
  sameMenu,
  saveBody,
  setVisible,
  type Menu,
  type MenuNode,
  type MenuPath,
  type MenuRow,
} from '@/lib/menus'
import { notify } from '@/lib/notify'
import { badRequestMessages } from '@/lib/save-errors'
import { useMenu, useMenus } from '../queries'

// cms-guide.md §10.1 point 1: no approval and no versions.
const GOES_LIVE = 'Changes go live on the website as soon as you save.'

/** cms-guide.md §10.2 "Menus": the header and footer, edited as a whole and saved with PUT. */
export const MenuScreen = requirePermission(
  'navigation.manage',
  function MenuScreen({ menuKey }: { menuKey: string }) {
    const menus = useMenus()
    const menu = useMenu(menuKey)
    // Tabs for the menus the backend has; the one asked for even before they load.
    const tabs = menus.data ?? [{ key: menuKey, name: menuKey, itemCount: 0 }]

    return (
      <>
        <PageHeader title="Menus" subtitle={`The website’s header and footer. ${GOES_LIVE}`} />
        <Tabs
          value={tabs.some((t) => t.key === menuKey) ? menuKey : false}
          aria-label="Menus"
          sx={{ mb: 2, borderBottom: 1, borderColor: 'divider' }}
        >
          {tabs.map((t) => (
            <Tab
              key={t.key}
              value={t.key}
              label={t.name}
              component={NextLink}
              href={`/menus/${encodeURIComponent(t.key)}`}
            />
          ))}
        </Tabs>
        {menu.error ? (
          <ErrorNotice error={menu.error} onRetry={() => void menu.refetch()} />
        ) : !menu.data ? (
          <Loading />
        ) : (
          // A new revision (a save, or a reload after someone else's) starts afresh.
          <MenuEditor
            key={`${menu.data.key}:${menu.data.revision}`}
            menu={menu.data}
            reload={() => void menu.refetch()}
            reloading={menu.isFetching}
          />
        )}
      </>
    )
  },
)

function MenuEditor({
  menu,
  reload,
  reloading,
}: {
  menu: Menu
  reload: () => void
  reloading: boolean
}) {
  const queryClient = useQueryClient()
  const flat = isFlatMenu(menu.key)
  const [initial] = useState(() => menuRows(menu))
  const [rows, setRows] = useState(initial)
  const [saving, setSaving] = useState(false)
  const [problems, setProblems] = useState<string[]>([])
  const [conflict, setConflict] = useState<string | null>(null)
  const [failure, setFailure] = useState<string | null>(null)
  const changed = useMemo(() => !sameMenu(rows, initial), [rows, initial])
  const leaveDialog = useLeaveGuard(changed && !saving)
  const count = countItems(rows)
  const top = useDragSort(`menu-${menu.key}`, (from, to) => edit(moveRow(rows, { top: from }, to)))

  function edit(next: MenuRow[]) {
    setRows(next)
    setProblems([])
    setFailure(null)
  }

  async function save() {
    setProblems([])
    setConflict(null)
    setFailure(null)
    const local = menuProblems(rows)
    if (local.length) {
      setProblems(local)
      return
    }
    setSaving(true)
    try {
      const { data, error, response } = await cms.PUT('/cms/menus/{key}', {
        params: { path: { key: menu.key } },
        body: saveBody(menu.revision, rows),
      })
      if (response.ok && data) {
        notify(`${menu.name} saved. It’s live on the website.`, 'success')
        void queryClient.invalidateQueries({ queryKey: [...MENUS_KEY, 'list'] })
        // A page's usage lists the menus it is in (§10.2, §8).
        void queryClient.invalidateQueries({ queryKey: [...CONTENT_ITEMS_KEY, 'usage'] })
        queryClient.setQueryData([...MENUS_KEY, 'menu', menu.key], data)
        return
      }
      if (response.status === 409 && isMenuChanged(error)) {
        setConflict(bodyMessage(error) ?? MENU_CHANGED_MESSAGE)
      } else if (response.status === 400) {
        // §10.2 "Checks (400 with the list)".
        const messages = badRequestMessages(error)
        setProblems(describeProblems(messages.length ? messages : [response.statusText], rows))
      } else {
        setFailure(
          describeError(
            new ApiError(response.status, bodyMessage(error) ?? response.statusText, error),
          ),
        )
      }
    } catch (e) {
      setFailure(describeError(e))
    } finally {
      setSaving(false)
    }
  }

  const actions = (
    <Stack direction="row" spacing={1}>
      <Button onClick={() => edit(initial)} disabled={!changed || saving}>
        Undo changes
      </Button>
      <Button variant="contained" onClick={() => void save()} disabled={!changed} loading={saving}>
        Save
      </Button>
    </Stack>
  )

  return (
    <Panel title={menu.name} actions={actions}>
      {conflict && (
        <Notice
          severity="error"
          action={
            <Button color="inherit" size="small" onClick={reload} loading={reloading}>
              Reload
            </Button>
          }
        >
          {conflict} Reloading shows the menu as it is now; your changes here are lost.
        </Notice>
      )}
      {problems.length > 0 && (
        <Notice severity="error" title="The menu wasn’t saved">
          <Box component="ul" sx={{ m: 0, pl: 2.5 }}>
            {problems.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </Box>
        </Notice>
      )}
      {failure && <Notice severity="error">{failure}</Notice>}
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        {flat
          ? 'The footer has one level. '
          : 'At most two levels: a top item and the pages under it. '}
        Each item shows its page’s title: to change the words, rename the page. Pages that aren’t
        live stay in the menu, but the website leaves them out until they’re published.
      </Typography>

      <Stack role="list" aria-label={`${menu.name} items`} spacing={0.5}>
        {rows.length === 0 && (
          <Typography color="text.secondary" sx={{ py: 2 }}>
            This menu is empty.
          </Typography>
        )}
        {rows.map((row, i) => (
          <Box
            key={row.key}
            role="listitem"
            aria-label={row.title}
            {...top.rowProps(i)}
            sx={{
              border: 1,
              borderRadius: 1,
              borderColor: top.over === i && top.dragging !== i ? 'primary.main' : 'divider',
              opacity: top.dragging === i ? 0.5 : 1,
            }}
          >
            <Row
              page={row}
              at={{ top: i }}
              siblings={rows.length}
              handle={top.handleProps(i)}
              indentReason={indentBlocked(rows, { top: i }, flat)}
              flat={flat}
              onEdit={edit}
              rows={rows}
            />
            {row.children.length > 0 && <Children parent={row} top={i} rows={rows} onEdit={edit} />}
          </Box>
        ))}
      </Stack>

      <Box sx={{ mt: 3 }}>
        <Typography variant="subtitle2" sx={{ mb: 1 }}>
          Add a page
        </Typography>
        {count >= MAX_MENU_ITEMS ? (
          <Typography variant="body2" color="text.secondary">
            A menu can have at most {MAX_MENU_ITEMS} items.
          </Typography>
        ) : (
          <AnyPagePicker
            label="Page"
            value={null}
            defaultType="static"
            clearOnPick
            onChange={(page) => {
              if (!page) return
              const already = rows.some(
                (r) =>
                  r.contentItemId === page.id ||
                  r.children.some((c) => c.contentItemId === page.id),
              )
              edit(addPage(rows, page))
              notify(
                already
                  ? `“${page.title}” is already in this menu; it’s added again at the end.`
                  : `“${page.title}” added at the end. Save to put it on the website.`,
                'info',
              )
            }}
          />
        )}
      </Box>
      {leaveDialog}
    </Panel>
  )
}

/** The pages under one top item, reordered among themselves. */
function Children({
  parent,
  top,
  rows,
  onEdit,
}: {
  parent: MenuRow
  top: number
  rows: MenuRow[]
  onEdit: (next: MenuRow[]) => void
}) {
  const sort = useDragSort(`menu-under-${parent.key}`, (from, to) =>
    onEdit(moveRow(rows, { top, child: from }, to)),
  )
  return (
    <Stack
      role="list"
      aria-label={`Under ${parent.title}`}
      sx={{ pl: 5, pr: 1, pb: 1 }}
      spacing={0.5}
    >
      {parent.children.map((child, j) => (
        <Box
          key={child.key}
          role="listitem"
          aria-label={child.title}
          {...sort.rowProps(j)}
          sx={{
            borderLeft: 2,
            borderColor: sort.over === j && sort.dragging !== j ? 'primary.main' : 'divider',
            opacity: sort.dragging === j ? 0.5 : 1,
          }}
        >
          <Row
            page={child}
            at={{ top, child: j }}
            siblings={parent.children.length}
            handle={sort.handleProps(j)}
            parentTitle={parent.title}
            parentGone={parentGone(parent)}
            rows={rows}
            onEdit={onEdit}
          />
        </Box>
      ))}
    </Stack>
  )
}

function Row({
  page,
  at,
  siblings,
  handle,
  indentReason,
  flat = false,
  parentTitle,
  parentGone = false,
  rows,
  onEdit,
}: {
  page: MenuNode
  at: MenuPath
  siblings: number
  handle: ReturnType<ReturnType<typeof useDragSort>['handleProps']>
  /** Top items only: why it can't go under the one above, or null. */
  indentReason?: string | null
  flat?: boolean
  /** Pages under a top item: that item's title. */
  parentTitle?: string
  /** The top item isn't shown, so the website lifts this page to the top level. */
  parentGone?: boolean
  rows: MenuRow[]
  onEdit: (next: MenuRow[]) => void
}) {
  const index = at.child ?? at.top
  const name = page.title
  return (
    <Stack
      direction="row"
      spacing={1}
      data-sort-preview=""
      sx={{ alignItems: 'center', px: 1, py: 0.75 }}
    >
      <DragHandle name={name} {...handle} />
      <Box sx={{ flex: 1, minWidth: 0, opacity: page.visible ? 1 : 0.65 }}>
        <Stack
          direction="row"
          spacing={1}
          useFlexGap
          sx={{ alignItems: 'center', flexWrap: 'wrap' }}
        >
          <Link
            component={NextLink}
            href={contentItemHref({ id: page.contentItemId, contentTypeKey: page.contentTypeKey })}
            underline="hover"
            sx={{ fontWeight: 500 }}
          >
            {page.title}
          </Link>
          <Marks page={page} parentGone={parentGone} />
        </Stack>
        <Typography variant="caption" color="text.secondary" sx={{ fontFamily: 'monospace' }}>
          /{page.slug}
        </Typography>
      </Box>
      <Stack direction="row" sx={{ flexShrink: 0 }}>
        <Action
          label={`Move ${name} up`}
          tip="Move up"
          disabled={index === 0}
          onClick={() => onEdit(moveRow(rows, at, index - 1))}
        >
          <ArrowUpwardOutlined fontSize="small" />
        </Action>
        <Action
          label={`Move ${name} down`}
          tip="Move down"
          disabled={index === siblings - 1}
          onClick={() => onEdit(moveRow(rows, at, index + 1))}
        >
          <ArrowDownwardOutlined fontSize="small" />
        </Action>
        {at.child === undefined && !flat && (
          <Action
            label={`Indent ${name}`}
            tip={indentReason ?? 'Move under the item above'}
            disabled={!!indentReason}
            onClick={() => onEdit(indent(rows, at))}
          >
            <FormatIndentIncrease fontSize="small" />
          </Action>
        )}
        {at.child !== undefined && (
          <Action
            label={`Outdent ${name}`}
            tip={`Move out from under ${parentTitle ?? 'its item'}`}
            onClick={() => onEdit(outdent(rows, at))}
          >
            <FormatIndentDecrease fontSize="small" />
          </Action>
        )}
        <Action
          label={`${page.visible ? 'Hide' : 'Show'} ${name}`}
          tip={page.visible ? 'Hide on the website' : 'Show on the website'}
          onClick={() => onEdit(setVisible(rows, at, !page.visible))}
        >
          {page.visible ? (
            <VisibilityOutlined fontSize="small" />
          ) : (
            <VisibilityOffOutlined fontSize="small" />
          )}
        </Action>
        <Action
          label={`Remove ${name}`}
          tip={
            at.child === undefined && rows[at.top].children.length
              ? 'Remove from the menu (the pages under it stay, as top items)'
              : 'Remove from the menu'
          }
          onClick={() => onEdit(removeRow(rows, at))}
        >
          <DeleteOutlineOutlined fontSize="small" />
        </Action>
      </Stack>
    </Stack>
  )
}

/** Hidden, not live, deleted: what the website does with this item. */
function Marks({ page, parentGone }: { page: MenuNode; parentGone: boolean }) {
  return (
    <>
      {!page.visible && <Chip size="small" label="Hidden" variant="outlined" />}
      {page.visible && isLive(page) && parentGone && (
        <Tooltip title="The item it is under isn’t shown, so the website shows this page as a top item.">
          <Chip size="small" label="Shown as a top item" variant="outlined" />
        </Tooltip>
      )}
      {page.deleted ? (
        <Tooltip title="The page was deleted. Remove it from the menu before saving.">
          <Chip size="small" color="error" label="Deleted" />
        </Tooltip>
      ) : (
        !isLive(page) && (
          <Tooltip title="The website leaves it out until the page is published.">
            <Chip
              size="small"
              color="warning"
              variant="outlined"
              label={`Not live · ${STATUS_LABEL[page.status]}`}
            />
          </Tooltip>
        )
      )}
    </>
  )
}

function Action({
  label,
  tip,
  disabled = false,
  onClick,
  children,
}: {
  label: string
  tip: string
  disabled?: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    // A disabled button gets no pointer events, so the tooltip hangs on a span.
    <Tooltip title={tip}>
      <span>
        <IconButton size="small" aria-label={label} disabled={disabled} onClick={onClick}>
          {children}
        </IconButton>
      </span>
    </Tooltip>
  )
}
