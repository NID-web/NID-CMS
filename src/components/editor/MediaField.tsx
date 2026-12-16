'use client'

import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import FormHelperText from '@mui/material/FormHelperText'
import FormLabel from '@mui/material/FormLabel'
import Stack from '@mui/material/Stack'
import Typography from '@mui/material/Typography'
import { useState } from 'react'
import { CropPhotoButton } from '@/components/media/CropPhotoButton'
import { MediaPicker } from '@/components/media/MediaPicker'
import { MediaThumb } from '@/components/media/MediaThumb'
import { AdjustPositionButton } from '@/components/media/PositionDialog'
import type { MediaRef } from '@/lib/content-form'
import type { SlotChoice } from '@/lib/image-frames'
import type { CropShape } from '@/lib/crop'
import { ACCEPT_LABEL, type Media, type MediaAccept, type MediaType } from '@/lib/media'

/** The library file as a page holds it (MediaRefDto), from what the picker returns. */
export function toMediaRef(media: Media): MediaRef {
  return {
    id: media.id,
    url: media.url,
    altText: media.altText ?? null,
    title: media.title ?? null,
    caption: media.caption ?? null,
    mimeType: media.mimeType,
    width: media.width ?? null,
    height: media.height ?? null,
    focal: media.focal ?? null,
  }
}

// A MediaRef has the MIME type, not the library's type.
function typeOf(ref: MediaRef): MediaType {
  if (ref.mimeType.startsWith('image/')) return 'IMAGE'
  if (ref.mimeType.startsWith('video/')) return 'VIDEO'
  return 'DOCUMENT'
}

/** The file's name as editors know it: its title, its alt text, or the end of its URL. */
export function mediaRefName(ref: MediaRef): string {
  return (
    ref.title?.trim() ||
    ref.altText?.trim() ||
    decodeURIComponent(ref.url.split('/').pop() ?? ref.id)
  )
}

/**
 * A portrait slot (a person's thumbnail) starts an upload's crop as a
 * square, the shape the website cuts the circle from.
 */
export function cropShapeFor(position: SlotChoice | undefined): CropShape | undefined {
  return position && 'slot' in position && position.slot.shapes.every((s) => s.round)
    ? 'square'
    : undefined
}

/**
 * One file from the media library for a page (the thumbnail, the SEO image):
 * a preview, and the MediaPicker to choose or change it. The page keeps the
 * file's id (media-storage-implementation.md §3). With `position`, an image
 * also gets "Adjust position" for the slot it fills on the website.
 */
export function MediaField({
  label,
  accept,
  value,
  onChange,
  readOnly = false,
  error,
  position,
}: {
  label: string
  accept: MediaAccept
  value: MediaRef | null
  onChange: (next: MediaRef | null) => void
  readOnly?: boolean
  error?: string
  /** The slot on the website, for the position popup (lib/image-frames.ts slotFor). */
  position?: SlotChoice
}) {
  const [picking, setPicking] = useState(false)
  return (
    <Box role="group" aria-label={label}>
      <FormLabel error={!!error} sx={{ display: 'block', mb: 1 }}>
        {label}
      </FormLabel>
      <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
        {value ? (
          <MediaThumb
            media={{ url: value.url, mediaType: typeOf(value), altText: value.altText ?? null }}
            size={88}
            focal={value.focal}
          />
        ) : (
          <Box
            sx={{
              width: 88,
              height: 88,
              border: 1,
              borderStyle: 'dashed',
              borderColor: 'divider',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Typography variant="caption" color="text.secondary">
              None
            </Typography>
          </Box>
        )}
        <Box sx={{ minWidth: 0 }}>
          {value && (
            <Typography variant="body2" noWrap title={mediaRefName(value)} sx={{ mb: 1 }}>
              {mediaRefName(value)}
            </Typography>
          )}
          <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
            {!readOnly && (
              <Button size="small" variant="outlined" onClick={() => setPicking(true)}>
                {value ? 'Change' : `Choose from ${ACCEPT_LABEL[accept]}`}
              </Button>
            )}
            {!readOnly && value && typeOf(value) === 'IMAGE' && (
              <CropPhotoButton
                media={value}
                cropShape={cropShapeFor(position)}
                onCropped={(media) => onChange(toMediaRef(media))}
              />
            )}
            {/* The position is the file's, saved on its own (PositionDialog).
                Offered only to someone who may change this page's images:
                anyone else with media.upload can still set it in Media. */}
            {!readOnly && value && typeOf(value) === 'IMAGE' && position && 'slot' in position && (
              <AdjustPositionButton mediaId={value.id} slot={position.slot} />
            )}
            {!readOnly && value && (
              <Button size="small" color="error" onClick={() => onChange(null)}>
                Remove
              </Button>
            )}
          </Stack>
        </Box>
      </Stack>
      {position && 'note' in position && <FormHelperText>{position.note}</FormHelperText>}
      {error && <FormHelperText error>{error}</FormHelperText>}
      {picking && (
        <MediaPicker
          open
          accept={accept}
          cropShape={cropShapeFor(position)}
          onClose={() => setPicking(false)}
          onSelect={(media) => {
            onChange(toMediaRef(media))
            setPicking(false)
          }}
        />
      )}
    </Box>
  )
}
