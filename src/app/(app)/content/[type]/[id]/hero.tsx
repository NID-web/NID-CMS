'use client'

import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Chip from '@mui/material/Chip'
import FormHelperText from '@mui/material/FormHelperText'
import Stack from '@mui/material/Stack'
import Typography from '@mui/material/Typography'
import { useState } from 'react'
import { mediaRefName, toMediaRef } from '@/components/editor/MediaField'
import { DragHandle, moved, RowActions } from '@/components/editor/inputs'
import { useDragSort } from '@/components/editor/useDragSort'
import { CropPhotoButton } from '@/components/media/CropPhotoButton'
import { MediaPicker } from '@/components/media/MediaPicker'
import { MediaThumb } from '@/components/media/MediaThumb'
import { AdjustPositionButton } from '@/components/media/PositionDialog'
import { Notice, Panel } from '@/components/ui'
import type { Item, MediaRef } from '@/lib/content-form'
import { cropLockFor } from '@/lib/crop'
import type { SlotChoice } from '@/lib/image-frames'
import { MAX_HERO } from '@/lib/sections'

// cms-guide.md §3.6: the GET's mode is read-only, worked out from the number
// of files; the save sends only the files (§7.4).
const MODE_LABEL: Record<NonNullable<Item['hero']>['mode'], string> = {
  STATIC: 'One banner (STATIC)',
  CAROUSEL: 'A slider (CAROUSEL)',
}

function describe(count: number): string {
  if (count === 0) return 'No hero.'
  if (count === 1) return 'One banner.'
  return `A slider of ${count}, in this order. How it moves is up to the website.`
}

const isVideo = (m: MediaRef) => m.mimeType.startsWith('video/')

/**
 * The hero (§3.6, §7.4): none, one banner, or a slider of 1–20 images and
 * videos. One file is a banner and more are a slider: the editor only
 * chooses the files and their order.
 */
export function HeroPanel({
  hero,
  loadedMode,
  onChange,
  readOnly,
  error,
  position,
}: {
  hero: MediaRef[]
  /** The mode as the page was loaded, shown as a label. */
  loadedMode: NonNullable<Item['hero']>['mode'] | null
  onChange: (hero: MediaRef[]) => void
  readOnly: boolean
  error?: string
  /** The slot the hero fills on the website, or why the website doesn't show it. */
  position: SlotChoice
}) {
  const [picking, setPicking] = useState(false)
  const drag = useDragSort('hero', (from, to) => onChange(moved(hero, from, to)))
  // A hero's crop keeps the slot's widest shape, so what the editor crops is
  // what a computer shows, with no position step after it (lib/crop.ts CropLock).
  const cropLock = 'slot' in position ? cropLockFor(position.slot) : undefined
  return (
    <Panel
      title="Hero"
      actions={
        <Chip
          size="small"
          variant="outlined"
          label={loadedMode ? `Saved as: ${MODE_LABEL[loadedMode]}` : 'Saved as: no hero'}
        />
      }
    >
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        {describe(hero.length)}
      </Typography>
      {'note' in position && <Notice severity="info">{position.note}</Notice>}
      <Stack
        component="ol"
        spacing={1}
        aria-label="Hero files"
        sx={{ m: 0, p: 0, listStyle: 'none' }}
      >
        {hero.map((media, i) => (
          <Stack
            component="li"
            key={media.id}
            direction="row"
            spacing={1.5}
            {...(readOnly ? {} : drag.rowProps(i))}
            sx={{
              alignItems: 'center',
              p: 1,
              border: 1,
              borderColor: drag.over === i ? 'primary.main' : 'divider',
              borderRadius: 1,
              opacity: drag.dragging === i ? 0.5 : 1,
            }}
          >
            {!readOnly && <DragHandle name={`hero file ${i + 1}`} {...drag.handleProps(i)} />}
            <MediaThumb
              media={{
                url: media.url,
                mediaType: isVideo(media) ? 'VIDEO' : 'IMAGE',
                altText: media.altText ?? null,
              }}
              size={64}
              focal={media.focal}
            />
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography variant="body2" noWrap title={mediaRefName(media)}>
                {mediaRefName(media)}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                {isVideo(media) ? 'Video' : 'Image'}
                {i === 0 && hero.length > 1 ? ' · shown first' : ''}
              </Typography>
            </Box>
            {!readOnly && !isVideo(media) && (
              <CropPhotoButton
                media={media}
                cropShape="banner"
                cropLock={cropLock}
                onCropped={(cropped) =>
                  onChange(hero.map((m) => (m.id === media.id ? toMediaRef(cropped) : m)))
                }
              />
            )}
            {!readOnly && !isVideo(media) && 'slot' in position && (
              <AdjustPositionButton mediaId={media.id} slot={position.slot} />
            )}
            {!readOnly && (
              <RowActions
                index={i}
                count={hero.length}
                name={`hero file ${i + 1}`}
                onMove={(from, to) => onChange(moved(hero, from, to))}
                onRemove={() => onChange(hero.filter((m) => m.id !== media.id))}
              />
            )}
          </Stack>
        ))}
      </Stack>
      {!readOnly && hero.length < MAX_HERO && (
        <Button size="small" variant="outlined" sx={{ mt: 2 }} onClick={() => setPicking(true)}>
          {hero.length === 0 ? 'Add a hero image or video' : 'Add to the slider'}
        </Button>
      )}
      {!readOnly && hero.length >= MAX_HERO && (
        <FormHelperText>A slider holds at most {MAX_HERO} files.</FormHelperText>
      )}
      {error && <FormHelperText error>{error}</FormHelperText>}
      {picking && (
        <MediaPicker
          open
          accept="visual"
          cropShape="banner"
          cropLock={cropLock}
          onClose={() => setPicking(false)}
          onSelect={(media) => {
            // The same file twice in one slider is never what's meant.
            if (!hero.some((m) => m.id === media.id)) onChange([...hero, toMediaRef(media)])
            setPicking(false)
          }}
        />
      )}
    </Panel>
  )
}
