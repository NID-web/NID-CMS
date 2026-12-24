'use client'

import Button from '@mui/material/Button'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import DialogTitle from '@mui/material/DialogTitle'
import { useQuery } from '@tanstack/react-query'
import { useId, useState } from 'react'
import { useMe } from '@/components/session'
import { ErrorNotice, Loading } from '@/components/ui'
import { can } from '@/lib/access'
import { api, ApiError, bodyMessage, cms, unwrap } from '@/lib/api/client'
import { canCrop, type CropLock, type CropShape } from '@/lib/crop'
import { fieldsOf, type Media } from '@/lib/media'
import { notify } from '@/lib/notify'
import type { StartFile } from '@/lib/upload-flow'
import { UploadForm } from './UploadForm'

// "Crop" for a photo already in the library. A file is never changed in place,
// because other pages may use it (media-storage-implementation.md §3): the crop
// is uploaded as a new file, with the photo's own details filled in, and takes
// the old one's place in this field only. The page still has to be saved.

/** Shown only with media.upload, which the new file needs (§7); the backend checks it again. */
export function CropPhotoButton({
  media,
  cropShape,
  cropLock,
  onCropped,
}: {
  media: { id: string; mimeType: string }
  cropShape?: CropShape
  /** The website slot's shape, held (UploadForm). */
  cropLock?: CropLock
  onCropped: (media: Media) => void
}) {
  const me = useMe()
  const [open, setOpen] = useState(false)
  if (!can(me, 'media.upload') || !canCrop({ name: '', type: media.mimeType })) return null
  return (
    <>
      <Button size="small" variant="outlined" onClick={() => setOpen(true)}>
        Crop
      </Button>
      {open && (
        <CropPhotoDialog
          id={media.id}
          cropShape={cropShape}
          cropLock={cropLock}
          onClose={() => setOpen(false)}
          onCropped={(cropped) => {
            setOpen(false)
            onCropped(cropped)
            notify('Cropped photo added. Save the page to use it.', 'success')
          }}
        />
      )}
    </>
  )
}

/** The photo and its details, as an upload starts from them. */
async function loadPhoto(id: string): Promise<StartFile> {
  const media = await unwrap(cms.GET('/cms/media/{id}', { params: { path: { id } } }))
  const res = await api.fetch(`/api/media-file/${encodeURIComponent(id)}`)
  if (!res.ok) {
    const body: unknown = await res.json().catch(() => undefined)
    throw new ApiError(res.status, bodyMessage(body) || 'This photo couldn’t be opened.', body)
  }
  return {
    file: new File([await res.blob()], media.originalFilename, { type: media.mimeType }),
    fields: fieldsOf(media),
  }
}

function CropPhotoDialog({
  id,
  cropShape,
  cropLock,
  onClose,
  onCropped,
}: {
  id: string
  cropShape?: CropShape
  cropLock?: CropLock
  onClose: () => void
  onCropped: (media: Media) => void
}) {
  const titleId = useId()
  const [busy, setBusy] = useState(false)
  const photo = useQuery({
    // Not under MEDIA_KEY: the upload's own invalidation would fetch the photo again.
    queryKey: ['crop-source', id],
    queryFn: () => loadPhoto(id),
    // Up to 5 MB: kept only while the popup is open, and not fetched again
    // under the editor's hands.
    gcTime: 0,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  })
  return (
    <Dialog
      open
      onClose={busy ? undefined : onClose}
      fullWidth
      maxWidth="md"
      aria-labelledby={titleId}
    >
      <DialogTitle id={titleId}>Crop photo</DialogTitle>
      <DialogContent dividers>
        {photo.data ? (
          <UploadForm
            accept="images"
            cropShape={cropShape}
            cropLock={cropLock}
            start={photo.data}
            onBusyChange={setBusy}
            onCancel={onClose}
            onUploaded={onCropped}
          />
        ) : photo.error ? (
          <ErrorNotice error={photo.error} onRetry={() => photo.refetch()} />
        ) : (
          <Loading />
        )}
      </DialogContent>
      {!photo.data && (
        <DialogActions>
          <Button onClick={onClose}>Cancel</Button>
        </DialogActions>
      )}
    </Dialog>
  )
}
