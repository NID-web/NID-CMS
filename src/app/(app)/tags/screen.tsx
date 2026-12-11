'use client'

import AddOutlined from '@mui/icons-material/AddOutlined'
import ArrowDownwardOutlined from '@mui/icons-material/ArrowDownwardOutlined'
import ArrowUpwardOutlined from '@mui/icons-material/ArrowUpwardOutlined'
import DeleteOutlined from '@mui/icons-material/DeleteOutlined'
import EditOutlined from '@mui/icons-material/EditOutlined'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import IconButton from '@mui/material/IconButton'
import Paper from '@mui/material/Paper'
import Stack from '@mui/material/Stack'
import Table from '@mui/material/Table'
import TableBody from '@mui/material/TableBody'
import TableCell from '@mui/material/TableCell'
import TableContainer from '@mui/material/TableContainer'
import TableHead from '@mui/material/TableHead'
import TableRow from '@mui/material/TableRow'
import Tooltip from '@mui/material/Tooltip'
import Typography from '@mui/material/Typography'
import { useState, type ReactNode } from 'react'
import { DragHandle } from '@/components/editor/inputs'
import { useDragSort } from '@/components/editor/useDragSort'
import { requirePermission } from '@/components/session'
import { ErrorNotice, Loading, PageHeader, Panel } from '@/components/ui'
import { reorderedIds, type ManagedTag, type TagGroup } from '@/lib/tags'
import {
  AddGroupDialog,
  AddTagDialog,
  DeleteGroupDialog,
  DeleteTagDialog,
  RenameDialog,
} from './dialogs'
import { useManagedTagGroups, useReorderTags } from './queries'

type Open =
  | { kind: 'add-group' }
  | { kind: 'add-tag'; group: TagGroup }
  | { kind: 'rename-group'; group: TagGroup }
  | { kind: 'rename-tag'; tag: ManagedTag; group: TagGroup }
  | { kind: 'delete-group'; group: TagGroup }
  | { kind: 'delete-tag'; tag: ManagedTag }

/**
 * cms-guide.md §3.3 "Manage tags", §10.2: groups and their tags, so a new
 * tag doesn't need a developer. Changes go live at once (§10.1 point 1).
 */
export const TagsScreen = requirePermission('taxonomies.manage', function TagsScreen() {
  const groups = useManagedTagGroups()
  const [open, setOpen] = useState<Open | null>(null)
  const close = () => setOpen(null)

  return (
    <>
      <PageHeader
        title="Tags"
        subtitle="Tags pick out pages for lists on the website, such as Notable alumni. Changes go live at once."
        actions={
          <Button
            variant="contained"
            startIcon={<AddOutlined />}
            onClick={() => setOpen({ kind: 'add-group' })}
          >
            Add tag group
          </Button>
        }
      />
      {groups.error && !groups.data ? (
        <ErrorNotice error={groups.error} onRetry={() => void groups.refetch()} />
      ) : !groups.data ? (
        <Loading />
      ) : groups.data.length === 0 ? (
        <Typography color="text.secondary">No tag groups yet.</Typography>
      ) : (
        groups.data.map((group) => <GroupPanel key={group.id} group={group} onOpen={setOpen} />)
      )}

      {open?.kind === 'add-group' && <AddGroupDialog onClose={close} />}
      {open?.kind === 'add-tag' && <AddTagDialog group={open.group} onClose={close} />}
      {open?.kind === 'rename-group' && (
        <RenameDialog target={{ kind: 'group', group: open.group }} onClose={close} />
      )}
      {open?.kind === 'rename-tag' && (
        <RenameDialog target={{ kind: 'tag', tag: open.tag, group: open.group }} onClose={close} />
      )}
      {open?.kind === 'delete-group' && <DeleteGroupDialog group={open.group} onClose={close} />}
      {open?.kind === 'delete-tag' && <DeleteTagDialog tag={open.tag} onClose={close} />}
    </>
  )
})

function GroupPanel({ group, onOpen }: { group: TagGroup; onOpen: (open: Open) => void }) {
  const reorder = useReorderTags(group.id)
  const move = (from: number, to: number) => {
    if (to < 0 || to >= group.tags.length || from === to) return
    reorder.mutate(reorderedIds(group.tags, from, to))
  }
  const sort = useDragSort(`tags-${group.id}`, move)
  const hasTags = group.tags.length > 0

  return (
    <Panel
      title={group.name}
      actions={
        <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
          <Button
            size="small"
            startIcon={<AddOutlined />}
            onClick={() => onOpen({ kind: 'add-tag', group })}
          >
            Add tag
          </Button>
          <Action
            label={`Rename the group ${group.name}`}
            tip="Rename the group"
            onClick={() => onOpen({ kind: 'rename-group', group })}
          >
            <EditOutlined fontSize="small" />
          </Action>
          {/* §10.1 point 5: a group can only be deleted when it has no tags. */}
          <Action
            label={`Delete the group ${group.name}`}
            tip={
              hasTags
                ? 'Delete its tags first: only an empty group can be deleted.'
                : 'Delete the group'
            }
            disabled={hasTags}
            onClick={() => onOpen({ kind: 'delete-group', group })}
          >
            <DeleteOutlined fontSize="small" />
          </Action>
        </Stack>
      }
    >
      <Typography variant="body2" color="text.secondary" sx={{ mt: -1.5, mb: 2 }}>
        Key{' '}
        <Box component="code" sx={{ fontFamily: 'monospace' }}>
          {group.key}
        </Box>
        {group.nameHi && <> · हिन्दी: {group.nameHi}</>}
      </Typography>
      {!hasTags ? (
        <Typography color="text.secondary">No tags in this group.</Typography>
      ) : (
        <TableContainer component={Paper} variant="outlined">
          <Table size="small" aria-label={`Tags in ${group.name}`}>
            <TableHead>
              <TableRow>
                <TableCell padding="checkbox" />
                <TableCell>Name</TableCell>
                <TableCell>Slug</TableCell>
                <TableCell align="right">Pages</TableCell>
                <TableCell />
              </TableRow>
            </TableHead>
            <TableBody>
              {group.tags.map((tag, i) => (
                <TableRow
                  key={tag.id}
                  hover
                  {...sort.rowProps(i)}
                  sx={{
                    opacity: sort.dragging === i ? 0.5 : 1,
                    outline: sort.over === i && sort.dragging !== i ? 2 : 0,
                    outlineColor: 'primary.main',
                  }}
                >
                  <TableCell padding="checkbox" data-sort-preview="">
                    <DragHandle name={tag.name} {...sort.handleProps(i)} />
                  </TableCell>
                  <TableCell>
                    {tag.name}
                    {tag.nameHi && (
                      <Typography variant="body2" color="text.secondary" lang="hi">
                        {tag.nameHi}
                      </Typography>
                    )}
                  </TableCell>
                  <TableCell>
                    <Typography component="code" variant="body2" sx={{ fontFamily: 'monospace' }}>
                      {tag.slug}
                    </Typography>
                  </TableCell>
                  <TableCell align="right">{tag.pageCount}</TableCell>
                  <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                    <Action
                      label={`Move ${tag.name} up`}
                      tip="Move up"
                      disabled={i === 0 || reorder.isPending}
                      onClick={() => move(i, i - 1)}
                    >
                      <ArrowUpwardOutlined fontSize="small" />
                    </Action>
                    <Action
                      label={`Move ${tag.name} down`}
                      tip="Move down"
                      disabled={i === group.tags.length - 1 || reorder.isPending}
                      onClick={() => move(i, i + 1)}
                    >
                      <ArrowDownwardOutlined fontSize="small" />
                    </Action>
                    <Action
                      label={`Rename ${tag.name}`}
                      tip="Rename"
                      onClick={() => onOpen({ kind: 'rename-tag', tag, group })}
                    >
                      <EditOutlined fontSize="small" />
                    </Action>
                    <Action
                      label={`Delete ${tag.name}`}
                      tip="Delete"
                      onClick={() => onOpen({ kind: 'delete-tag', tag })}
                    >
                      <DeleteOutlined fontSize="small" />
                    </Action>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}
    </Panel>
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
