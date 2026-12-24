'use client'

import CloudUploadOutlined from '@mui/icons-material/CloudUploadOutlined'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import LinearProgress from '@mui/material/LinearProgress'
import Stack from '@mui/material/Stack'
import TextField from '@mui/material/TextField'
import Typography from '@mui/material/Typography'
import { useEffect, useId, useReducer, useRef, useState } from 'react'
import { Notice } from '@/components/ui'
import { uploadMedia } from '@/lib/api/upload'
import { describeError } from '@/lib/errors'
import {
  ACCEPT_LABEL,
  acceptAttribute,
  ALT_TEXT_HELP,
  ALT_TEXT_VIDEO_HELP,
  formatBytes,
  SIZE_LIMIT,
  TITLE_DOCUMENT_HELP,
  TYPE_LABEL,
  type Media,
  type MediaAccept,
  type MediaFields,
} from '@/lib/media'
import { canCrop, type CropLock, type CropShape } from '@/lib/crop'
import {
  INITIAL_UPLOAD,
  startAtCrop,
  uploadBlocked,
  uploadBody,
  uploadReducer,
  type StartFile,
} from '@/lib/upload-flow'
import { useInvalidateMedia } from '@/app/(app)/media/queries'
import { CropStep } from './CropStep'

/**
 * Uploads one file to the library (media-storage-implementation.md §7): drop
 * or pick it, crop it if it's a photo (optional), fill in its details, watch
 * it go. `accept` narrows what a media field can take; null takes everything
 * the library does.
 */
export function UploadForm({
  accept,
  cropShape = 'free',
  cropLock,
  start,
  onUploaded,
  onCancel,
  onBusyChange,
}: {
  accept: MediaAccept | null
  /** The shape the crop starts in: Square for a person's thumbnail. */
  cropShape?: CropShape
  /** The website slot's shape, held in the crop (a hero's): no shape choice. */
  cropLock?: CropLock
  /** A library photo to crop (CropPhotoButton): starts at the crop, and takes no other file. */
  start?: StartFile
  onUploaded: (media: Media) => void
  onCancel: () => void
  /** True while a file is on its way up, so a dialog around it can refuse to close. */
  onBusyChange?: (busy: boolean) => void
}) {
  const [state, dispatch] = useReducer(uploadReducer, start, (from) =>
    from ? startAtCrop(from) : INITIAL_UPLOAD,
  )
  const invalidate = useInvalidateMedia()
  const abortRef = useRef<AbortController | null>(null)
  const uploading = state.step === 'uploading'

  useEffect(() => onBusyChange?.(uploading), [uploading, onBusyChange])
  // Leaving mid-upload (the dialog closed some other way) stops it.
  useEffect(() => () => abortRef.current?.abort(), [])

  // Sending is a side effect of entering the uploading step.
  const file = state.step === 'uploading' ? state.file : null
  useEffect(() => {
    if (state.step !== 'uploading') return
    const controller = new AbortController()
    abortRef.current = controller
    uploadMedia(uploadBody(state.file, state.type, state.fields), {
      signal: controller.signal,
      onProgress: (fraction) => dispatch({ kind: 'progress', fraction }),
    }).then(
      (media) => {
        dispatch({ kind: 'succeeded', media })
        void invalidate()
        onUploaded(media)
      },
      (error: unknown) => {
        if (controller.signal.aborted) return dispatch({ kind: 'cancelled' })
        const message = describeError(error)
        // null: the client is already on its way to /login.
        if (message) dispatch({ kind: 'failed', message })
      },
    )
    return () => {
      abortRef.current = null
    }
    // Runs once per upload: `file` changes only when a new one starts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [file])

  const preview = usePreviewUrl(
    state.step !== 'empty' && state.step !== 'done' && state.type === 'IMAGE' ? state.file : null,
  )

  if (state.step === 'done') return null

  const choose = (picked: File | undefined) => {
    if (picked) dispatch({ kind: 'choose', file: picked, accept })
  }

  if (state.step === 'empty') {
    return (
      <Stack spacing={2}>
        {state.rejection && <Notice severity="warning">{state.rejection}</Notice>}
        <DropZone accept={accept} onFile={choose} />
        <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
          <Button onClick={onCancel}>Cancel</Button>
        </Box>
      </Stack>
    )
  }

  if (state.step === 'cropping') {
    return (
      <CropStep
        file={state.original}
        initialShape={cropShape}
        lock={cropLock}
        previous={state.crop}
        onCrop={(file, crop) => dispatch({ kind: 'cropped', file, crop })}
        // The whole photo is in the library already: nothing to upload.
        onWholePhoto={start ? onCancel : () => dispatch({ kind: 'wholePhoto' })}
        wholePhotoLabel={start ? 'Cancel' : undefined}
      />
    )
  }

  const { type, fields, errors } = state
  const blocked = uploadBlocked(state)
  const edit = (field: keyof MediaFields) => (event: React.ChangeEvent<HTMLInputElement>) =>
    dispatch({ kind: 'edit', field, value: event.target.value })

  return (
    <Box
      component="form"
      noValidate
      onSubmit={(event: React.FormEvent) => {
        event.preventDefault()
        dispatch({ kind: 'submit' })
      }}
    >
      <Stack spacing={2.5}>
        {state.step === 'ready' && state.failure && (
          <Notice severity="error" title="The upload didn’t go through">
            {state.failure}
          </Notice>
        )}
        {blocked && <Notice severity="warning">{blocked}</Notice>}

        <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
          {preview && (
            <Box
              component="img"
              src={preview}
              alt=""
              sx={{ width: 96, height: 96, objectFit: 'cover', borderRadius: 1, flexShrink: 0 }}
            />
          )}
          <Box sx={{ minWidth: 0, flexGrow: 1 }}>
            <Typography noWrap title={state.file.name}>
              {state.file.name}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {TYPE_LABEL[type]} · {formatBytes(state.file.size)}
              {state.crop && ' · cropped'}
            </Typography>
          </Box>
          {!uploading && (
            <Stack spacing={0.5} sx={{ alignItems: 'flex-end', flexShrink: 0 }}>
              {canCrop(state.original) && (
                <Button variant="outlined" onClick={() => dispatch({ kind: 'startCrop' })}>
                  {state.crop ? 'Change the crop' : 'Crop'}
                </Button>
              )}
              {!start && (
                <ChooseButton accept={accept} onFile={choose} variant="text">
                  Choose another file
                </ChooseButton>
              )}
            </Stack>
          )}
        </Stack>

        {type !== 'DOCUMENT' && (
          <TextField
            label="Alt text"
            required
            multiline
            value={fields.altText}
            onChange={edit('altText')}
            error={!!errors.altText}
            helperText={errors.altText ?? (type === 'IMAGE' ? ALT_TEXT_HELP : ALT_TEXT_VIDEO_HELP)}
            disabled={uploading}
            autoFocus
          />
        )}
        <TextField
          label="Title"
          required={type === 'DOCUMENT'}
          value={fields.title}
          onChange={edit('title')}
          error={!!errors.title}
          helperText={errors.title ?? (type === 'DOCUMENT' ? TITLE_DOCUMENT_HELP : 'Optional.')}
          disabled={uploading}
          autoFocus={type === 'DOCUMENT'}
        />
        <TextField
          label="Caption"
          value={fields.caption}
          onChange={edit('caption')}
          helperText="Optional."
          disabled={uploading}
        />
        <TextField
          label="Credit"
          value={fields.credit}
          onChange={edit('credit')}
          helperText="Optional, e.g. “Photo: NID Photography Lab”."
          disabled={uploading}
        />

        {state.step === 'uploading' && (
          <Box>
            <LinearProgress
              variant="determinate"
              value={Math.round(state.progress * 100)}
              aria-label="Upload progress"
            />
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
              {state.progress < 1
                ? `Uploading… ${Math.round(state.progress * 100)}%`
                : 'Saving in the library…'}
            </Typography>
          </Box>
        )}

        <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end' }}>
          <Button onClick={uploading ? () => abortRef.current?.abort() : onCancel}>
            {uploading ? 'Stop upload' : 'Cancel'}
          </Button>
          <Button
            type="submit"
            variant="contained"
            loading={uploading}
            disabled={!!blocked && !uploading}
          >
            Upload
          </Button>
        </Stack>
      </Stack>
    </Box>
  )
}

function DropZone({
  accept,
  onFile,
}: {
  accept: MediaAccept | null
  onFile: (file: File | undefined) => void
}) {
  const [over, setOver] = useState(false)
  const hintId = useId()
  const limits = accept ? ACCEPT_HINT[accept] : ACCEPT_HINT.all
  return (
    <Box
      onDragOver={(event) => {
        event.preventDefault()
        setOver(true)
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(event) => {
        event.preventDefault()
        setOver(false)
        onFile(event.dataTransfer.files[0])
      }}
      data-testid="drop-zone"
      sx={{
        border: 2,
        borderStyle: 'dashed',
        borderColor: over ? 'primary.main' : 'divider',
        bgcolor: over ? 'action.hover' : 'transparent',
        borderRadius: 2,
        p: 4,
        textAlign: 'center',
      }}
    >
      <CloudUploadOutlined color="action" sx={{ fontSize: 48 }} />
      <Typography sx={{ mt: 1 }}>Drop a file here, or</Typography>
      <ChooseButton accept={accept} onFile={onFile} variant="outlined" describedBy={hintId}>
        Choose a file
      </ChooseButton>
      <Typography id={hintId} variant="body2" color="text.secondary" sx={{ mt: 1.5 }}>
        {limits}
      </Typography>
    </Box>
  )
}

const limit = (type: keyof typeof SIZE_LIMIT) => formatBytes(SIZE_LIMIT[type])

// media-storage-implementation.md §1 and §7: the formats and sizes accepted.
const ACCEPT_HINT: Record<MediaAccept | 'all', string> = {
  all: `JPEG, PNG, WebP or GIF images up to ${limit('IMAGE')}, MP4 videos up to ${limit('VIDEO')}, PDFs up to ${limit('DOCUMENT')}. Files are stored as uploaded, so resize them first.`,
  images: `JPEG, PNG, WebP or GIF, up to ${limit('IMAGE')}. Images are stored as uploaded, so resize them first.`,
  videos: `MP4, up to ${limit('VIDEO')}.`,
  documents: `PDF, up to ${limit('DOCUMENT')}.`,
  visual: `JPEG, PNG, WebP or GIF images up to ${limit('IMAGE')}, MP4 videos up to ${limit('VIDEO')}.`,
}

function ChooseButton({
  accept,
  onFile,
  variant,
  describedBy,
  children,
}: {
  accept: MediaAccept | null
  onFile: (file: File | undefined) => void
  variant: 'text' | 'outlined'
  describedBy?: string
  children: React.ReactNode
}) {
  return (
    <Button
      component="label"
      variant={variant}
      sx={{ mt: variant === 'outlined' ? 1 : 0 }}
      aria-describedby={describedBy}
    >
      {children}
      <input
        hidden
        type="file"
        accept={acceptAttribute(accept)}
        aria-label={accept ? `Choose ${ACCEPT_LABEL[accept]}` : 'Choose a file'}
        onChange={(event) => {
          onFile(event.target.files?.[0])
          // The same file picked again after a refusal still fires a change.
          event.target.value = ''
        }}
      />
    </Button>
  )
}

/**
 * A data: URL of a chosen image, for the preview beside its details. Read
 * asynchronously, so a 5 MB image doesn't hold up the form, and with nothing
 * to revoke afterwards.
 */
function usePreviewUrl(file: File | null): string | null {
  const [preview, setPreview] = useState<{ file: File; url: string } | null>(null)
  useEffect(() => {
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') setPreview({ file, url: reader.result })
    }
    reader.readAsDataURL(file)
    return () => reader.abort()
  }, [file])
  // Never the previous file's picture while the next one is read.
  return preview && preview.file === file ? preview.url : null
}
