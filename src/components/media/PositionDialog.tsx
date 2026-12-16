'use client'

import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import ButtonBase from '@mui/material/ButtonBase'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import DialogTitle from '@mui/material/DialogTitle'
import Stack from '@mui/material/Stack'
import Typography from '@mui/material/Typography'
import { createContext, useContext, useEffect, useId, useRef, useState } from 'react'
import { useMe } from '@/components/session'
import { ErrorNotice, Loading, Notice } from '@/components/ui'
import { can } from '@/lib/access'
import {
  CENTRE,
  describeFocal,
  focalFromFrame,
  frameFor,
  freeAxes,
  hasSize,
  nudge,
  sameFocal,
  showsWholePhoto,
  widestShape,
  type Focal,
  type ImageSlot,
  type Shape,
} from '@/lib/image-frames'
import { usageSummary, type MediaDetail } from '@/lib/media'
import { notify } from '@/lib/notify'
import { useMedia, useUpdateMedia } from '@/app/(app)/media/queries'

// The photo's position: which part of it the website shows in each slot
// (lib/image-frames.ts). It belongs to the file (media-storage-implementation.md
// §2, PATCH /cms/media/:id in §7), so it changes every page that uses the
// photo, at once, outside any page's save and approval.

export const POSITION_SAVED = 'Position saved. It shows on the website within about 10 minutes.'
const NO_SIZE = 'This image’s size isn’t known, so its position can’t be set.'
const WHOLE_PHOTO = 'This shape shows the whole photo.'

/**
 * Told when a position is saved, so an open page editor can show the new
 * crop without touching its own unsaved changes (lib/content-form.ts
 * withMediaFocal).
 */
const PositionSavedContext = createContext<((mediaId: string, focal: Focal) => void) | null>(null)
export const PositionSavedProvider = PositionSavedContext.Provider

/**
 * "Adjust position" for one image in one slot. Shown only with media.upload,
 * the permission PATCH /cms/media/:id needs (§7): for display only, the
 * backend checks the save.
 */
export function AdjustPositionButton({
  mediaId,
  slot,
  onSaved,
}: {
  mediaId: string
  slot: ImageSlot
  onSaved?: (focal: Focal) => void
}) {
  const me = useMe()
  const saved = useContext(PositionSavedContext)
  const [open, setOpen] = useState(false)
  if (!can(me, 'media.upload')) return null
  return (
    <>
      <Button size="small" variant="outlined" onClick={() => setOpen(true)}>
        Adjust position
      </Button>
      {open && (
        <PositionDialog
          mediaId={mediaId}
          slot={slot}
          onClose={() => setOpen(false)}
          onSaved={(focal) => {
            saved?.(mediaId, focal)
            onSaved?.(focal)
          }}
        />
      )}
    </>
  )
}

/** The popup. Mount it to open it: it loads the file afresh, with where it's used. */
export function PositionDialog({
  mediaId,
  slot,
  onClose,
  onSaved,
}: {
  mediaId: string
  slot: ImageSlot
  onClose: () => void
  onSaved: (focal: Focal) => void
}) {
  const titleId = useId()
  const media = useMedia(mediaId)
  const [busy, setBusy] = useState(false)
  return (
    <Dialog
      open
      onClose={busy ? undefined : onClose}
      fullWidth
      maxWidth="md"
      aria-labelledby={titleId}
    >
      <DialogTitle id={titleId}>Adjust position: {slot.name}</DialogTitle>
      {media.data ? (
        <PositionEditor
          media={media.data}
          slot={slot}
          onBusyChange={setBusy}
          onClose={onClose}
          onSaved={(focal) => {
            onSaved(focal)
            onClose()
          }}
        />
      ) : (
        <>
          <DialogContent dividers>
            {media.error ? (
              <ErrorNotice error={media.error} onRetry={() => media.refetch()} />
            ) : (
              <Loading />
            )}
          </DialogContent>
          <DialogActions>
            <Button onClick={onClose}>Cancel</Button>
          </DialogActions>
        </>
      )}
    </Dialog>
  )
}

function PositionEditor({
  media,
  slot,
  onBusyChange,
  onClose,
  onSaved,
}: {
  media: MediaDetail
  slot: ImageSlot
  onBusyChange: (busy: boolean) => void
  onClose: () => void
  onSaved: (focal: Focal) => void
}) {
  // The file's position as stored, read afresh: someone may have moved it
  // since the page was loaded.
  const stored = media.focal ?? CENTRE
  const [focal, setFocal] = useState<Focal>(stored)
  const [shape, setShape] = useState<Shape>(() => widestShape(slot))
  const update = useUpdateMedia(media.id)
  const usage = usageSummary(media.usages)

  if (!hasSize(media)) {
    return (
      <>
        <DialogContent dividers>
          <Notice severity="warning">{NO_SIZE}</Notice>
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose}>Close</Button>
        </DialogActions>
      </>
    )
  }
  const { width, height } = media

  function save() {
    onBusyChange(true)
    update.mutate(
      { focalX: focal.x, focalY: focal.y },
      {
        onSuccess: (saved) => {
          notify(POSITION_SAVED, 'success')
          onSaved(saved.focal ?? focal)
        },
        onSettled: () => onBusyChange(false),
      },
    )
  }

  return (
    <>
      <DialogContent dividers>
        <Stack spacing={2} useFlexGap>
          {update.error && <ErrorNotice error={update.error} />}
          <FrameEditor
            url={media.url}
            width={width}
            height={height}
            shape={shape}
            focal={focal}
            onChange={setFocal}
          />
          <Typography variant="body2" color="text.secondary" aria-live="polite">
            {showsWholePhoto(width, height, shape.ratio)
              ? WHOLE_PHOTO
              : `Drag the frame, or click the photo. Position: ${describeFocal(focal)}.`}
          </Typography>

          <Box>
            <Typography variant="subtitle2" component="h3">
              On the website
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
              Choose a shape to move its frame.
            </Typography>
            <Stack
              direction="row"
              spacing={2}
              useFlexGap
              role="group"
              aria-label="Shapes on the website"
              sx={{ flexWrap: 'wrap', alignItems: 'flex-end' }}
            >
              {slot.shapes.map((s) => (
                <ShapePreview
                  key={s.label}
                  url={media.url}
                  shape={s}
                  focal={focal}
                  whole={showsWholePhoto(width, height, s.ratio)}
                  selected={s === shape}
                  onSelect={() => setShape(s)}
                />
              ))}
            </Stack>
          </Box>

          <Notice severity="warning">
            The position belongs to the photo, so it changes on every page that uses it.{' '}
            {usage.line}
            {usage.names && (
              <Box component="span" sx={{ display: 'block', mt: 0.5 }}>
                {usage.names}
              </Box>
            )}
          </Notice>
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={update.isPending}>
          Cancel
        </Button>
        <Button
          onClick={() => setFocal(CENTRE)}
          disabled={update.isPending || sameFocal(focal, CENTRE)}
        >
          Reset to centre
        </Button>
        <Button
          variant="contained"
          onClick={save}
          loading={update.isPending}
          disabled={sameFocal(focal, stored)}
        >
          Save position
        </Button>
      </DialogActions>
    </>
  )
}

// The tallest the photo is drawn, so the previews and buttons stay on screen.
const PHOTO_MAX_HEIGHT = '52vh'

/**
 * The photo with one frame in the chosen shape and everything outside it
 * dimmed. Drag the frame or click the photo (pointer events, so mouse, pen
 * and touch alike); arrow keys move it 1%, with Shift 10%. Coordinates are
 * worked out in the photo's own pixels from the drawn box, which has exactly
 * the photo's shape, so a click beside the photo can't count as one on it.
 */
function FrameEditor({
  url,
  width,
  height,
  shape,
  focal,
  onChange,
}: {
  url: string
  width: number
  height: number
  shape: Shape
  focal: Focal
  onChange: (focal: Focal) => void
}) {
  const frameRef = useRef<HTMLDivElement>(null)
  const drag = useRef<{ x: number; y: number; left: number; top: number; scale: number } | null>(
    null,
  )
  // The frame takes the focus as the popup opens, so the arrow keys work at once.
  useEffect(() => frameRef.current?.focus(), [])
  const frame = frameFor(width, height, shape.ratio, focal)
  const free = freeAxes(width, height, shape.ratio)
  const movable = free.x || free.y
  const pct = (n: number, of: number) => `${(n / of) * 100}%`

  const focalAt = (left: number, top: number) =>
    focalFromFrame(width, height, shape.ratio, left, top, focal)

  function onPointerDown(event: React.PointerEvent<HTMLDivElement>) {
    if (event.button !== 0 || !movable) return
    const box = event.currentTarget.getBoundingClientRect()
    const scale = width / box.width
    const x = (event.clientX - box.left) * scale
    const y = (event.clientY - box.top) * scale
    const inFrame =
      x >= frame.left &&
      x <= frame.left + frame.width &&
      y >= frame.top &&
      y <= frame.top + frame.height
    // A click outside the frame centres it there, and the drag carries on from it.
    const next = inFrame ? focal : focalAt(x - frame.width / 2, y - frame.height / 2)
    if (!inFrame) onChange(next)
    const start = frameFor(width, height, shape.ratio, next)
    drag.current = { x: event.clientX, y: event.clientY, left: start.left, top: start.top, scale }
    event.currentTarget.setPointerCapture(event.pointerId)
    event.preventDefault()
    frameRef.current?.focus()
  }

  function onPointerMove(event: React.PointerEvent<HTMLDivElement>) {
    const d = drag.current
    if (!d) return
    onChange(
      focalAt(d.left + (event.clientX - d.x) * d.scale, d.top + (event.clientY - d.y) * d.scale),
    )
  }

  const endDrag = () => {
    drag.current = null
  }

  function onKeyDown(event: React.KeyboardEvent) {
    const step = event.shiftKey ? 0.1 : 0.01
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    }
    const move = moves[event.key]
    if (!move) return
    event.preventDefault()
    onChange(nudge(focal, move[0], move[1], free))
  }

  return (
    <Box
      data-testid="position-photo"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      sx={{
        position: 'relative',
        mx: 'auto',
        width: `min(100%, calc(${PHOTO_MAX_HEIGHT} * ${width / height}))`,
        aspectRatio: `${width} / ${height}`,
        overflow: 'hidden',
        bgcolor: 'grey.200',
        cursor: movable ? 'crosshair' : 'default',
        // The page mustn't scroll under a finger dragging the frame.
        touchAction: 'none',
        userSelect: 'none',
      }}
    >
      <Box
        component="img"
        src={url}
        alt=""
        draggable={false}
        sx={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          display: 'block',
          pointerEvents: 'none',
        }}
      />
      <Box
        ref={frameRef}
        role="application"
        aria-roledescription="frame"
        aria-label={`${shape.label} frame. Move it with the arrow keys, further with Shift.`}
        tabIndex={0}
        onKeyDown={onKeyDown}
        sx={{
          position: 'absolute',
          left: pct(frame.left, width),
          top: pct(frame.top, height),
          width: pct(frame.width, width),
          height: pct(frame.height, height),
          borderRadius: shape.round ? '50%' : 0,
          border: '2px solid #fff',
          // The dimmed photo outside the frame: a shadow as large as any photo.
          boxShadow: '0 0 0 1px rgba(0,0,0,0.6), 0 0 0 9999px rgba(0,0,0,0.55)',
          cursor: movable ? 'move' : 'default',
          outline: 'none',
          '&:focus-visible': {
            boxShadow: '0 0 0 3px #1976d2, 0 0 0 5px #fff, 0 0 0 9999px rgba(0,0,0,0.55)',
          },
        }}
      />
    </Box>
  )
}

// How tall each preview is drawn; its width follows its shape.
const PREVIEW_HEIGHT = 72

/** One shape as the website draws it: `object-fit: cover` at the position (TileImage.tsx). */
function ShapePreview({
  url,
  shape,
  focal,
  whole,
  selected,
  onSelect,
}: {
  url: string
  shape: Shape
  focal: Focal
  whole: boolean
  selected: boolean
  onSelect: () => void
}) {
  return (
    <ButtonBase
      onClick={onSelect}
      aria-pressed={selected}
      sx={{
        flexDirection: 'column',
        alignItems: 'flex-start',
        gap: 0.5,
        p: 0.75,
        borderRadius: 1,
        border: 2,
        borderColor: selected ? 'primary.main' : 'transparent',
        '&.Mui-focusVisible': { outline: '2px solid', outlineColor: 'primary.main' },
      }}
    >
      <Box
        component="img"
        src={url}
        alt=""
        draggable={false}
        sx={{
          display: 'block',
          height: PREVIEW_HEIGHT,
          width: Math.round(PREVIEW_HEIGHT * shape.ratio),
          objectFit: 'cover',
          objectPosition: `${focal.x * 100}% ${focal.y * 100}%`,
          borderRadius: shape.round ? '50%' : 0,
          bgcolor: 'grey.200',
        }}
      />
      <Typography variant="caption" component="span" sx={{ lineHeight: 1.3, textAlign: 'left' }}>
        {shape.label}
        {whole && (
          <Box component="span" sx={{ display: 'block', color: 'text.secondary' }}>
            Whole photo
          </Box>
        )}
      </Typography>
    </ButtonBase>
  )
}
