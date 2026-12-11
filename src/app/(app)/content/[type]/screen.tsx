'use client'

import AddOutlined from '@mui/icons-material/AddOutlined'
import SearchOutlined from '@mui/icons-material/SearchOutlined'
import StarRounded from '@mui/icons-material/StarRounded'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import InputAdornment from '@mui/material/InputAdornment'
import LinearProgress from '@mui/material/LinearProgress'
import MuiLink from '@mui/material/Link'
import MenuItem from '@mui/material/MenuItem'
import Paper from '@mui/material/Paper'
import Tab from '@mui/material/Tab'
import Table from '@mui/material/Table'
import TableBody from '@mui/material/TableBody'
import TableCell from '@mui/material/TableCell'
import TableContainer from '@mui/material/TableContainer'
import TableHead from '@mui/material/TableHead'
import TableRow from '@mui/material/TableRow'
import Tabs from '@mui/material/Tabs'
import TextField from '@mui/material/TextField'
import Typography from '@mui/material/Typography'
import { visuallyHidden } from '@mui/utils'
import { useQueryClient } from '@tanstack/react-query'
import NextLink from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useEffect, useMemo, useState } from 'react'
import { contentTypeHref } from '@/components/shell/nav'
import {
  ActionBand,
  ConfirmDialog,
  ErrorNotice,
  Loading,
  Notice,
  PageHeader,
  Pager,
} from '@/components/ui'
import { ApiError, bodyMessage, cms } from '@/lib/api/client'
import { CONTENT_ITEMS_KEY, CONTENT_TYPES_KEY } from '@/lib/api/query-keys'
import { restoreOutcome } from '@/lib/content-actions'
import {
  changeListState,
  isFiltered,
  LIMITS,
  listStateToSearch,
  parseListState,
  SORT_LABEL,
  STATUS_FILTERS,
  STATUS_LABEL,
  type ContentListItem,
  type ContentListState,
  type ContentSort,
  type ContentStatus,
} from '@/lib/content-list'
import { formatDate, formatDateTime, formatRelative } from '@/lib/dates'
import { notify } from '@/lib/notify'
import { useDepartments } from '../../departments/queries'
import { useContentItems, useContentTypes } from '../queries'
import { ContentStatusChip } from '../status-chip'
import { NewPageDialog } from './new-page-dialog'

const SEARCH_DELAY_MS = 300

// cms-guide.md §6 (GET /cms/content-items) and §8.1 (the Deleted list).
export function ContentListScreen({ type }: { type: string }) {
  const types = useContentTypes()

  if (types.error && !types.data) {
    return <ErrorNotice error={types.error} onRetry={() => types.refetch()} />
  }
  if (!types.data) return <Loading />

  const contentType = types.data.find((t) => t.key === type)
  if (!contentType) {
    return (
      <>
        <PageHeader title="Content" />
        <Notice severity="warning">
          There’s no content type “{type}”, or you don’t have access to it.
        </Notice>
      </>
    )
  }
  return (
    <ItemList
      key={type}
      type={type}
      name={contentType.displayName}
      canCreate={contentType.can.create}
      canDelete={contentType.can.delete}
    />
  )
}

function ItemList({
  type,
  name,
  canCreate,
  canDelete,
}: {
  type: string
  name: string
  canCreate: boolean
  canDelete: boolean
}) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const urlState = useMemo(() => parseListState(searchParams), [searchParams])
  // §8.1: the Deleted list needs `delete`; without it a ?deleted=true link
  // shows the live list rather than a refusal.
  const state = canDelete ? urlState : { ...urlState, deleted: false }

  const items = useContentItems(type, state)
  const departments = useDepartments()
  // Read once per visit: "3 hours ago" doesn't need to tick.
  const [now] = useState(() => Date.now())
  const [creating, setCreating] = useState(false)
  const [restoring, setRestoring] = useState<ContentListItem | null>(null)

  // A new page or tab is a step Back can undo, and starts at the top; a
  // filter replaces the URL and leaves the filters where they are on screen.
  const go = (change: Partial<ContentListState>, mode: 'push' | 'replace' = 'replace') => {
    const url = `${pathname}${listStateToSearch(changeListState(state, change))}`
    if (mode === 'push') router.push(url)
    else router.replace(url, { scroll: false })
  }

  // The search box answers as you type, but the URL (and so the request)
  // follows a moment later. Back, Forward or "Clear filters" move the URL
  // under it, and the box follows (derived during render, not in an effect).
  const [searchInput, setSearchInput] = useState(state.search)
  const [searchInUrl, setSearchInUrl] = useState(state.search)
  // What this box last put in the URL: when that arrives, the box may already
  // hold more letters, which must not be overwritten.
  const [sentSearch, setSentSearch] = useState<string | null>(null)
  if (state.search !== searchInUrl) {
    setSearchInUrl(state.search)
    if (state.search === sentSearch) setSentSearch(null)
    else setSearchInput(state.search)
  }
  useEffect(() => {
    if (searchInput === state.search) return
    const timer = setTimeout(() => {
      setSentSearch(searchInput)
      go({ search: searchInput })
    }, SEARCH_DELAY_MS)
    return () => clearTimeout(timer)
    // `go` is rebuilt every render from the URL; restarting on a URL change
    // means it never sends an older filter back.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchInput, searchParams])

  const data = items.data
  const filtered = isFiltered(state)

  return (
    <>
      <PageHeader
        title={name}
        actions={
          // §6 `can.create`: for at least one department; the dialog offers which.
          canCreate && (
            <Button
              variant="contained"
              startIcon={<AddOutlined />}
              onClick={() => setCreating(true)}
            >
              New page
            </Button>
          )
        }
      />
      {creating && <NewPageDialog type={type} typeName={name} onClose={() => setCreating(false)} />}
      {restoring && <RestoreDialog item={restoring} onClose={() => setRestoring(null)} />}

      {canDelete && (
        <Tabs
          value={state.deleted ? 'deleted' : 'live'}
          onChange={(_, value) => go({ deleted: value === 'deleted' }, 'push')}
          sx={{ mb: 2, borderBottom: 1, borderColor: 'divider' }}
        >
          <Tab value="live" label="All" />
          <Tab value="deleted" label="Deleted" />
        </Tabs>
      )}

      <ActionBand>
        <TextField
          size="small"
          placeholder="Search title or slug"
          value={searchInput}
          onChange={(event) => setSearchInput(event.target.value)}
          slotProps={{
            htmlInput: { 'aria-label': 'Search title or slug' },
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <SearchOutlined fontSize="small" />
                </InputAdornment>
              ),
            },
          }}
          sx={{ minWidth: 240 }}
        />
        <TextField
          select
          size="small"
          label="Status"
          value={state.status}
          onChange={(event) => go({ status: event.target.value as ContentStatus | '' })}
          sx={{ minWidth: 150 }}
        >
          <MenuItem value="">Any status</MenuItem>
          {STATUS_FILTERS.map((status) => (
            <MenuItem key={status} value={status}>
              {STATUS_LABEL[status]}
            </MenuItem>
          ))}
        </TextField>
        <TextField
          select
          size="small"
          label="Department"
          value={departments.data ? state.departmentId : ''}
          onChange={(event) =>
            go({ departmentId: event.target.value === '' ? '' : Number(event.target.value) })
          }
          sx={{ minWidth: 170 }}
        >
          <MenuItem value="">Any department</MenuItem>
          {departments.data?.map((department) => (
            <MenuItem key={department.id} value={department.id}>
              {department.name}
              {!department.isActive && ' (off)'}
            </MenuItem>
          ))}
        </TextField>
        <TextField
          select
          size="small"
          label="Featured"
          value={String(state.featured)}
          onChange={(event) =>
            go({ featured: event.target.value === '' ? '' : event.target.value === 'true' })
          }
          sx={{ minWidth: 150 }}
        >
          <MenuItem value="">Any</MenuItem>
          <MenuItem value="true">Featured</MenuItem>
          <MenuItem value="false">Not featured</MenuItem>
        </TextField>
        <TextField
          select
          size="small"
          label="Sort"
          value={state.sort}
          onChange={(event) => go({ sort: event.target.value as ContentSort })}
          sx={{ minWidth: 180 }}
        >
          {Object.entries(SORT_LABEL).map(([value, label]) => (
            <MenuItem key={value} value={value}>
              {label}
            </MenuItem>
          ))}
        </TextField>
        <TextField
          select
          size="small"
          label="Per page"
          value={state.limit}
          onChange={(event) => go({ limit: Number(event.target.value) })}
          sx={{ minWidth: 100 }}
        >
          {/* A hand-typed ?limit= that isn't in the list still shows. */}
          {[...new Set([...LIMITS, state.limit])]
            .sort((a, b) => a - b)
            .map((limit) => (
              <MenuItem key={limit} value={limit}>
                {limit}
              </MenuItem>
            ))}
        </TextField>
      </ActionBand>

      {items.error && !data ? (
        <ErrorNotice error={items.error} onRetry={() => items.refetch()} />
      ) : !data ? (
        <Loading />
      ) : (
        <>
          <Box sx={{ height: 4 }}>{items.isFetching && <LinearProgress />}</Box>
          <TableContainer component={Paper} variant="outlined">
            <Table size="small" aria-label={state.deleted ? `Deleted ${name}` : name}>
              <TableHead>
                <TableRow>
                  <TableCell>Title</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell>Department</TableCell>
                  <TableCell>Featured</TableCell>
                  <TableCell>{state.deleted ? 'Deleted' : 'Updated'}</TableCell>
                  <TableCell>Published</TableCell>
                  {state.deleted && (
                    <TableCell>
                      <Box component="span" sx={visuallyHidden}>
                        Actions
                      </Box>
                    </TableCell>
                  )}
                </TableRow>
              </TableHead>
              <TableBody>
                {data.items.map((item) => (
                  <ItemRow
                    key={item.id}
                    item={item}
                    href={state.deleted ? null : `${contentTypeHref(type)}/${item.id}`}
                    deleted={state.deleted}
                    now={now}
                    onOpen={(href) => router.push(href)}
                    onRestore={() => setRestoring(item)}
                  />
                ))}
                {!data.items.length && (
                  <TableRow>
                    <TableCell colSpan={state.deleted ? 7 : 6} sx={{ py: 4, textAlign: 'center' }}>
                      <EmptyList
                        name={name}
                        deleted={state.deleted}
                        filtered={filtered}
                        pastEnd={state.page > 1 && data.pagination.total > 0}
                        onClear={() =>
                          go({ search: '', status: '', departmentId: '', featured: '' })
                        }
                        onFirstPage={() => go({ page: 1 })}
                      />
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </TableContainer>
          <Pager
            page={data.pagination.page}
            pageSize={data.pagination.limit}
            total={data.pagination.total}
            onPageChange={(page) => go({ page }, 'push')}
          />
        </>
      )}
    </>
  )
}

function EmptyList({
  name,
  deleted,
  filtered,
  pastEnd,
  onClear,
  onFirstPage,
}: {
  name: string
  deleted: boolean
  filtered: boolean
  pastEnd: boolean
  onClear: () => void
  onFirstPage: () => void
}) {
  if (pastEnd) {
    return (
      <>
        <Typography color="text.secondary">This page is past the end of the list.</Typography>
        <Button onClick={onFirstPage} sx={{ mt: 1 }}>
          Go to the first page
        </Button>
      </>
    )
  }
  if (filtered) {
    return (
      <>
        <Typography color="text.secondary">Nothing matches these filters.</Typography>
        <Button onClick={onClear} sx={{ mt: 1 }}>
          Clear filters
        </Button>
      </>
    )
  }
  return (
    <Typography color="text.secondary">
      {deleted ? `No deleted ${name} items.` : `No ${name} items yet.`}
    </Typography>
  )
}

function ItemRow({
  item,
  href,
  deleted,
  now,
  onOpen,
  onRestore,
}: {
  item: ContentListItem
  /** Null in the Deleted list: a deleted item has no edit screen (§6: 404). */
  href: string | null
  deleted: boolean
  now: number
  onOpen: (href: string) => void
  onRestore: () => void
}) {
  const when = deleted ? item.deletedAt : item.updatedAt
  return (
    <TableRow
      hover={href !== null}
      onClick={href ? () => onOpen(href) : undefined}
      sx={href ? { cursor: 'pointer' } : undefined}
    >
      <TableCell sx={{ maxWidth: 420 }}>
        {href ? (
          <MuiLink
            component={NextLink}
            href={href}
            underline="hover"
            // The row navigates too; the link stays for keyboards and new tabs.
            onClick={(event) => event.stopPropagation()}
          >
            {item.title}
          </MuiLink>
        ) : (
          item.title
        )}
        <Typography variant="caption" color="text.secondary" component="div" noWrap>
          {item.slug}
          {/* §6: each row has canEdit; the editor opens read-only without it. */}
          {!deleted && !item.canEdit && ' · View only'}
        </Typography>
      </TableCell>
      <TableCell>
        <ContentStatusChip status={item.status} />
      </TableCell>
      <TableCell>
        {item.department?.name ?? (
          <Typography component="span" variant="body2" color="text.secondary">
            None
          </Typography>
        )}
      </TableCell>
      <TableCell>
        {item.isFeatured && <StarRounded color="warning" fontSize="small" titleAccess="Featured" />}
      </TableCell>
      <TableCell sx={{ whiteSpace: 'nowrap' }}>
        {when && (
          <span title={formatDateTime(when)}>
            {formatRelative(when, now)}
            {!deleted && item.updatedBy && (
              <Typography variant="caption" color="text.secondary" component="div">
                by {item.updatedBy.name}
              </Typography>
            )}
          </span>
        )}
      </TableCell>
      <TableCell sx={{ whiteSpace: 'nowrap' }}>
        {item.publishedAt ? (
          formatDate(item.publishedAt)
        ) : (
          <Typography component="span" variant="body2" color="text.secondary">
            —
          </Typography>
        )}
      </TableCell>
      {deleted && (
        <TableCell sx={{ textAlign: 'right' }}>
          {/* §8.1 `canDelete`: delete permission for this page's department. */}
          {item.canDelete && (
            <Button size="small" onClick={onRestore} aria-label={`Restore ${item.title}`}>
              Restore
            </Button>
          )}
        </TableCell>
      )}
    </TableRow>
  )
}

/**
 * §8.4: Restore brings a deleted page back; a published page comes back
 * unpublished, so someone checks it before it goes live again.
 */
function RestoreDialog({ item, onClose }: { item: ContentListItem; onClose: () => void }) {
  const queryClient = useQueryClient()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)

  async function restore() {
    setBusy(true)
    setError(null)
    try {
      const {
        data,
        error: body,
        response,
      } = await cms.POST('/cms/content-items/{id}/restore', {
        params: { path: { id: item.id } },
      })
      if (!response.ok || !data) {
        throw new ApiError(response.status, bodyMessage(body) ?? response.statusText, body)
      }
      void queryClient.invalidateQueries({ queryKey: [...CONTENT_ITEMS_KEY, 'list'] })
      void queryClient.invalidateQueries({ queryKey: CONTENT_TYPES_KEY, exact: true })
      notify(
        data.status === 'DRAFT'
          ? `“${data.title}” was restored as a draft.`
          : `“${data.title}” was restored, unpublished. Publish it once it’s checked.`,
        'success',
      )
      onClose()
    } catch (e) {
      setError(e)
    } finally {
      setBusy(false)
    }
  }

  return (
    <ConfirmDialog
      open
      title="Restore this page?"
      confirmLabel="Restore"
      busy={busy}
      onConfirm={() => void restore()}
      onClose={onClose}
    >
      {error !== null && <ErrorNotice error={error} />}“{item.title}” comes back to the CMS lists.{' '}
      {restoreOutcome(item.status)}
    </ConfirmDialog>
  )
}
