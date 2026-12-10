'use client'

import CloudUploadOutlined from '@mui/icons-material/CloudUploadOutlined'
import SearchOutlined from '@mui/icons-material/SearchOutlined'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Dialog from '@mui/material/Dialog'
import DialogContent from '@mui/material/DialogContent'
import DialogTitle from '@mui/material/DialogTitle'
import Drawer from '@mui/material/Drawer'
import InputAdornment from '@mui/material/InputAdornment'
import LinearProgress from '@mui/material/LinearProgress'
import MenuItem from '@mui/material/MenuItem'
import TextField from '@mui/material/TextField'
import Typography from '@mui/material/Typography'
import useMediaQuery from '@mui/material/useMediaQuery'
import type { Theme } from '@mui/material/styles'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useMemo, useState } from 'react'
import { MediaGrid } from '@/components/media/MediaGrid'
import { UploadForm } from '@/components/media/UploadForm'
import { useSearchBox } from '@/components/media/useSearchBox'
import { Can } from '@/components/session'
import { ActionBand, ErrorNotice, Loading, PageHeader, Pager } from '@/components/ui'
import {
  MEDIA_TYPES,
  mediaStateToSearch,
  parseMediaState,
  toMediaQuery,
  TYPE_PLURAL,
  type MediaListState,
  type MediaType,
} from '@/lib/media'
import { notify } from '@/lib/notify'
import { MediaDetailPanel } from './detail-panel'
import { useMediaList } from './queries'

const PANEL_WIDTH = 380

// media-storage-implementation.md §7: any CMS user may browse; uploading and
// editing need media.upload, deleting media.delete.
export function MediaScreen() {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const state = useMemo(() => parseMediaState(searchParams), [searchParams])
  // The open file is in the URL too, so a link shows it.
  const openId = searchParams.get('file')
  const wide = useMediaQuery((theme: Theme) => theme.breakpoints.up('lg'))
  const [uploadOpen, setUploadOpen] = useState(false)
  const [uploadBusy, setUploadBusy] = useState(false)

  const list = useMediaList(toMediaQuery(state))
  const data = list.data

  const go = (change: Partial<MediaListState>, file: string | null = openId, push = false) => {
    const next = { ...state, ...change }
    if (!('page' in change)) next.page = 1
    const params = new URLSearchParams(mediaStateToSearch(next).slice(1))
    if (file) params.set('file', file)
    const query = params.toString()
    const url = `${pathname}${query ? `?${query}` : ''}`
    // A new page is a step Back can undo, and starts at the top (as the item lists).
    if (push) router.push(url)
    else router.replace(url, { scroll: false })
  }
  const openFile = (id: string | null) => go({ page: state.page }, id)

  const [searchInput, setSearchInput] = useSearchBox(state.search, (search) => go({ search }))

  const panel = openId && (
    <MediaDetailPanel
      key={openId}
      id={openId}
      onClose={() => openFile(null)}
      onDeleted={() => openFile(null)}
    />
  )

  return (
    <>
      <PageHeader
        title="Media"
        subtitle="Images, videos and documents for every page."
        actions={
          <Can permission="media.upload">
            <Button
              variant="contained"
              startIcon={<CloudUploadOutlined />}
              onClick={() => setUploadOpen(true)}
            >
              Upload
            </Button>
          </Can>
        }
      />

      <ActionBand>
        <TextField
          size="small"
          placeholder="Search title, alt text or file name"
          value={searchInput}
          onChange={(event) => setSearchInput(event.target.value)}
          slotProps={{
            htmlInput: { 'aria-label': 'Search the media library' },
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <SearchOutlined fontSize="small" />
                </InputAdornment>
              ),
            },
          }}
          sx={{ minWidth: 300 }}
        />
        <TextField
          select
          size="small"
          label="Type"
          value={state.type}
          onChange={(event) => go({ type: event.target.value as MediaType | '' })}
          // "All types" is a value, so the label sits above it rather than over it.
          slotProps={{ inputLabel: { shrink: true }, select: { displayEmpty: true } }}
          sx={{ minWidth: 160 }}
        >
          <MenuItem value="">All types</MenuItem>
          {MEDIA_TYPES.map((type) => (
            <MenuItem key={type} value={type}>
              {TYPE_PLURAL[type]}
            </MenuItem>
          ))}
        </TextField>
      </ActionBand>

      <Box sx={{ display: 'flex', gap: 3, alignItems: 'flex-start' }}>
        <Box sx={{ flexGrow: 1, minWidth: 0 }}>
          {list.error && !data ? (
            <ErrorNotice error={list.error} onRetry={() => list.refetch()} />
          ) : !data ? (
            <Loading />
          ) : (
            <>
              <Box sx={{ height: 4, mb: 1 }}>{list.isFetching && <LinearProgress />}</Box>
              {data.items.length ? (
                <MediaGrid
                  items={data.items}
                  selectedId={openId}
                  label="Media library"
                  onSelect={(media) => openFile(media.id === openId ? null : media.id)}
                />
              ) : (
                <EmptyLibrary
                  state={state}
                  total={data.pagination.total}
                  onClear={() => go({ search: '', type: '' })}
                  onFirstPage={() => go({ page: 1 })}
                />
              )}
              <Pager
                page={data.pagination.page}
                pageSize={data.pagination.limit}
                total={data.pagination.total}
                onPageChange={(page) => go({ page }, openId, true)}
              />
            </>
          )}
        </Box>

        {wide && panel && (
          <Box
            component="aside"
            aria-label="File details"
            sx={{ width: PANEL_WIDTH, flexShrink: 0, position: 'sticky', top: 88 }}
          >
            {panel}
          </Box>
        )}
      </Box>

      {!wide && (
        <Drawer
          anchor="right"
          open={!!panel}
          onClose={() => openFile(null)}
          slotProps={{ paper: { sx: { width: { xs: '100%', sm: PANEL_WIDTH + 40 }, p: 2 } } }}
        >
          {panel}
        </Drawer>
      )}

      <Dialog
        open={uploadOpen}
        onClose={uploadBusy ? undefined : () => setUploadOpen(false)}
        fullWidth
        maxWidth="sm"
        aria-labelledby="upload-title"
      >
        <DialogTitle id="upload-title">Upload a file</DialogTitle>
        <DialogContent dividers>
          {uploadOpen && (
            <UploadForm
              accept={null}
              onBusyChange={setUploadBusy}
              onCancel={() => setUploadOpen(false)}
              onUploaded={(media) => {
                setUploadBusy(false)
                setUploadOpen(false)
                notify(`“${media.title || media.originalFilename}” uploaded.`, 'success')
                // Newest first: the new file is at the top of an unfiltered first page.
                go({ search: '', type: '', page: 1 }, media.id)
              }}
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}

function EmptyLibrary({
  state,
  total,
  onClear,
  onFirstPage,
}: {
  state: MediaListState
  total: number
  onClear: () => void
  onFirstPage: () => void
}) {
  const filtered = state.search.trim() !== '' || state.type !== ''
  return (
    <Box sx={{ py: 6, textAlign: 'center' }}>
      {state.page > 1 && total > 0 ? (
        <>
          <Typography color="text.secondary">This page is past the end of the library.</Typography>
          <Button onClick={onFirstPage} sx={{ mt: 1 }}>
            Go to the first page
          </Button>
        </>
      ) : filtered ? (
        <>
          <Typography color="text.secondary">No files match these filters.</Typography>
          <Button onClick={onClear} sx={{ mt: 1 }}>
            Clear filters
          </Button>
        </>
      ) : (
        <Typography color="text.secondary">The media library is empty.</Typography>
      )}
    </Box>
  )
}
