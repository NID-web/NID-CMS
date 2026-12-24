'use client'

import CloudUploadOutlined from '@mui/icons-material/CloudUploadOutlined'
import SearchOutlined from '@mui/icons-material/SearchOutlined'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import DialogTitle from '@mui/material/DialogTitle'
import InputAdornment from '@mui/material/InputAdornment'
import LinearProgress from '@mui/material/LinearProgress'
import Tab from '@mui/material/Tab'
import Tabs from '@mui/material/Tabs'
import TextField from '@mui/material/TextField'
import Typography from '@mui/material/Typography'
import { useState } from 'react'
import { useMe } from '@/components/session'
import { ErrorNotice, Loading, Pager } from '@/components/ui'
import { can } from '@/lib/access'
import {
  ACCEPTED_TYPES,
  mediaName,
  TYPE_PLURAL,
  toMediaQuery,
  type Media,
  type MediaAccept,
  type MediaType,
} from '@/lib/media'
import type { CropLock, CropShape } from '@/lib/crop'
import { useMediaList } from '@/app/(app)/media/queries'
import { MediaGrid } from './MediaGrid'
import { UploadForm } from './UploadForm'
import { useSearchBox } from './useSearchBox'

const PICKER_PAGE_SIZE = 18

const TITLE: Record<MediaAccept, string> = {
  images: 'Choose an image',
  videos: 'Choose a video',
  documents: 'Choose a document',
  visual: 'Choose an image or video',
}

const UPLOAD_TITLE: Record<MediaAccept, string> = {
  images: 'Upload an image',
  videos: 'Upload a video',
  documents: 'Upload a document',
  visual: 'Upload an image or video',
}

/**
 * Picks one file from the media library for a media field, or uploads one in
 * place (media-storage-implementation.md §3: the page form keeps the id).
 * `accept` is what the field takes: a thumbnail images, the hero images and
 * videos, a LINK block documents (cms-guide.md §7.4).
 *
 * Browsing needs only a CMS login; the Upload button shows with media.upload
 * (cms-permissions.md). Mount it when needed: it starts afresh each time.
 */
export function MediaPicker({
  open,
  accept,
  cropShape,
  cropLock,
  onSelect,
  onClose,
}: {
  open: boolean
  accept: MediaAccept
  /** The shape an upload's crop starts in (UploadForm). */
  cropShape?: CropShape
  /** The website slot's shape, held in an upload's crop (UploadForm). */
  cropLock?: CropLock
  onSelect: (media: Media) => void
  onClose: () => void
}) {
  const me = useMe()
  const types = ACCEPTED_TYPES[accept]
  // GET /cms/media takes one `type`, so "images and videos" is two tabs
  // rather than one mixed list (docs/PHASE2-NOTES.md §4 asks for several).
  const [type, setType] = useState<MediaType>(types[0])
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<Media | null>(null)
  const [uploading, setUploading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [searchInput, setSearchInput] = useSearchBox(search, (value) => {
    setSearch(value)
    setPage(1)
  })

  const list = useMediaList(toMediaQuery({ search, type, page }, PICKER_PAGE_SIZE), {
    enabled: open && !uploading,
  })
  const data = list.data
  const canUpload = can(me, 'media.upload')

  const close = () => {
    if (!busy) onClose()
  }

  return (
    <Dialog
      open={open}
      onClose={close}
      fullWidth
      maxWidth="md"
      aria-labelledby="media-picker-title"
      slotProps={{ paper: { sx: { height: { md: '85vh' } } } }}
    >
      <DialogTitle id="media-picker-title">
        {uploading ? UPLOAD_TITLE[accept] : TITLE[accept]}
      </DialogTitle>

      {uploading ? (
        <DialogContent dividers>
          <UploadForm
            accept={accept}
            cropShape={cropShape}
            cropLock={cropLock}
            onBusyChange={setBusy}
            onCancel={() => setUploading(false)}
            onUploaded={(media) => {
              setBusy(false)
              onSelect(media)
            }}
          />
        </DialogContent>
      ) : (
        <>
          <DialogContent dividers sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', alignItems: 'center' }}>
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
                sx={{ flexGrow: 1, minWidth: 240 }}
              />
              {canUpload && (
                <Button startIcon={<CloudUploadOutlined />} onClick={() => setUploading(true)}>
                  Upload
                </Button>
              )}
            </Box>

            {types.length > 1 && (
              <Tabs
                value={type}
                onChange={(_, value: MediaType) => {
                  setType(value)
                  setPage(1)
                }}
                sx={{ borderBottom: 1, borderColor: 'divider', minHeight: 40 }}
              >
                {types.map((t) => (
                  <Tab key={t} value={t} label={TYPE_PLURAL[t]} sx={{ minHeight: 40 }} />
                ))}
              </Tabs>
            )}

            <Box sx={{ height: 4, flexShrink: 0 }}>
              {list.isFetching && data && <LinearProgress />}
            </Box>

            {list.error && !data ? (
              <ErrorNotice error={list.error} onRetry={() => list.refetch()} />
            ) : !data ? (
              <Loading />
            ) : data.items.length ? (
              <Box sx={{ overflowY: 'auto', flexGrow: 1 }}>
                <MediaGrid
                  items={data.items}
                  selectedId={selected?.id ?? null}
                  label={TYPE_PLURAL[type]}
                  onSelect={setSelected}
                  onChoose={onSelect}
                />
              </Box>
            ) : (
              <Typography color="text.secondary" sx={{ py: 4, textAlign: 'center' }}>
                {search.trim()
                  ? `No ${TYPE_PLURAL[type].toLowerCase()} match “${search.trim()}”.`
                  : `There are no ${TYPE_PLURAL[type].toLowerCase()} in the library yet.`}
              </Typography>
            )}

            {data && data.pagination.total > PICKER_PAGE_SIZE && (
              <Pager
                page={data.pagination.page}
                pageSize={data.pagination.limit}
                total={data.pagination.total}
                onPageChange={setPage}
              />
            )}
          </DialogContent>
          <DialogActions sx={{ justifyContent: 'space-between', px: 3 }}>
            <Typography variant="body2" color="text.secondary" noWrap sx={{ minWidth: 0 }}>
              {selected ? `Selected: ${mediaName(selected)}` : 'Nothing selected'}
            </Typography>
            <Box sx={{ display: 'flex', gap: 1, flexShrink: 0 }}>
              <Button onClick={close}>Cancel</Button>
              <Button
                variant="contained"
                disabled={!selected}
                onClick={() => selected && onSelect(selected)}
              >
                Choose
              </Button>
            </Box>
          </DialogActions>
        </>
      )}
    </Dialog>
  )
}
