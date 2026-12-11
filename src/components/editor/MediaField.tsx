'use client'

import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import FormHelperText from '@mui/material/FormHelperText'
import FormLabel from '@mui/material/FormLabel'
import Stack from '@mui/material/Stack'
import Typography from '@mui/material/Typography'
import { useState } from 'react'
import { MediaPicker } from '@/components/media/MediaPicker'
import { MediaThumb } from '@/components/media/MediaThumb'
import type { MediaRef } from '@/lib/content-form'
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
 * One file from the media library for a page (the thumbnail, the SEO image):
 * a preview, and the MediaPicker to choose or change it. The page keeps the
 * file's id (media-storage-implementation.md §3).
 */
export function MediaField({
  label,
  accept,
  value,
  onChange,
  readOnly = false,
  error,
}: {
  label: string
  accept: MediaAccept
  value: MediaRef | null
  onChange: (next: MediaRef | null) => void
  readOnly?: boolean
  error?: string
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
          {!readOnly && (
            <Stack direction="row" spacing={1}>
              <Button size="small" variant="outlined" onClick={() => setPicking(true)}>
                {value ? 'Change' : `Choose from ${ACCEPT_LABEL[accept]}`}
              </Button>
              {value && (
                <Button size="small" color="error" onClick={() => onChange(null)}>
                  Remove
                </Button>
              )}
            </Stack>
          )}
        </Box>
      </Stack>
      {error && <FormHelperText error>{error}</FormHelperText>}
      {picking && (
        <MediaPicker
          open
          accept={accept}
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
