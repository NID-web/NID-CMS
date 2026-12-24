'use client'

import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Slider from '@mui/material/Slider'
import Stack from '@mui/material/Stack'
import ToggleButton from '@mui/material/ToggleButton'
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup'
import Typography from '@mui/material/Typography'
import { useEffect, useId, useRef, useState } from 'react'
import { Loading, Notice } from '@/components/ui'
import {
  CROP_SHAPES,
  cropFileName,
  ratioLabel,
  cropType,
  cropWarning,
  encodeAttempts,
  encodeUnderLimit,
  initialCrop,
  MAX_ZOOM,
  moveCrop,
  outputSize,
  ratioOf,
  reshapeCrop,
  resizeCrop,
  roundCrop,
  zoomCrop,
  zoomOf,
  type CropLock,
  type CropShape,
  type EncodeAttempt,
} from '@/lib/crop'
import type { Rect } from '@/lib/image-frames'
import type { CropChoice } from '@/lib/upload-flow'

// The optional crop before an upload (lib/crop.ts): drag and resize a frame,
// or zoom, then "Use crop" draws it on a canvas and hands back a new file.
// The whole photo stays the default.

// A person's portrait on the website: cards/PersonCard.tsx, size-36 (144px).
const PORTRAIT_SIZE = 144
const PHOTO_MAX_HEIGHT = '42vh'

export function CropStep({
  file,
  initialShape,
  lock,
  previous,
  onCrop,
  onWholePhoto,
  wholePhotoLabel = 'Use the whole photo',
}: {
  file: File
  initialShape: CropShape
  /** The website slot's shape, held: no shape choice (lib/crop.ts CropLock). */
  lock?: CropLock
  /** The crop made before, to carry on from. */
  previous: CropChoice | null
  onCrop: (file: File, crop: CropChoice) => void
  onWholePhoto: () => void
  wholePhotoLabel?: string
}) {
  const url = useObjectUrl(file)
  const [size, setSize] = useState<{ width: number; height: number } | null>(null)
  const [failed, setFailed] = useState(false)

  return (
    <Stack spacing={2}>
      {failed ? (
        <Notice severity="error">This photo can’t be opened for cropping.</Notice>
      ) : (
        url && (
          // Read once for its size, in the photo's EXIF rotation as browsers
          // draw it (image-orientation: from-image), the same the canvas uses.
          <Box
            component="img"
            src={url}
            alt=""
            onLoad={(event: React.SyntheticEvent<HTMLImageElement>) =>
              setSize({
                width: event.currentTarget.naturalWidth,
                height: event.currentTarget.naturalHeight,
              })
            }
            onError={() => setFailed(true)}
            sx={{ display: 'none' }}
          />
        )
      )}
      {!size || !url ? (
        !failed && <Loading />
      ) : (
        <CropEditor
          file={file}
          url={url}
          photo={size}
          initial={
            previous ?? {
              shape: initialShape,
              rect: initialCrop(size.width, size.height, lock?.ratio ?? ratioOf(initialShape)),
            }
          }
          lock={lock}
          onCrop={onCrop}
          onWholePhoto={onWholePhoto}
          wholePhotoLabel={wholePhotoLabel}
        />
      )}
      {(failed || !size) && (
        <Stack direction="row" sx={{ justifyContent: 'flex-end' }}>
          <Button onClick={onWholePhoto}>{wholePhotoLabel}</Button>
        </Stack>
      )}
    </Stack>
  )
}

function CropEditor({
  file,
  url,
  photo,
  initial,
  lock,
  onCrop,
  onWholePhoto,
  wholePhotoLabel,
}: {
  file: File
  url: string
  photo: { width: number; height: number }
  initial: CropChoice
  lock?: CropLock
  onCrop: (file: File, crop: CropChoice) => void
  onWholePhoto: () => void
  wholePhotoLabel: string
}) {
  const [shape, setShape] = useState<CropShape>(initial.shape)
  const [rect, setRect] = useState<Rect>(initial.rect)
  const [working, setWorking] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const ratio = lock?.ratio ?? ratioOf(shape)
  const result = outputSize(roundCrop(rect))
  // A held shape is a banner's: the desktop hero's width rule (cropWarning).
  const warning = cropWarning(lock ? 'banner' : shape, rect)
  const zoomId = useId()

  async function applyCrop() {
    setWorking(true)
    setError(null)
    try {
      const cropped = await renderCrop(file, roundCrop(rect))
      onCrop(cropped, { shape, rect })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The crop couldn’t be made.')
      setWorking(false)
    }
  }

  return (
    <Stack spacing={2} useFlexGap>
      {lock ? (
        <Typography variant="body2" color="text.secondary" data-testid="crop-lock">
          {`Shape: as the website shows this photo (${lock.label}, ${ratioLabel(lock.ratio)}). All of the crop shows there, so it needs no position afterwards.`}
          {lock.inner &&
            ` ${lock.inner.label}s show only the middle, inside the dashed lines: keep what matters there.`}
        </Typography>
      ) : (
        <ToggleButtonGroup
          exclusive
          size="small"
          value={shape}
          onChange={(_, next: CropShape | null) => {
            if (!next) return
            setShape(next)
            setRect((r) => reshapeCrop(r, ratioOf(next), photo))
          }}
          aria-label="Shape"
          sx={{ flexWrap: 'wrap' }}
        >
          {CROP_SHAPES.map((s) => (
            <ToggleButton key={s.shape} value={s.shape}>
              {s.label}
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
      )}

      <CropFrame
        url={url}
        photo={photo}
        rect={rect}
        ratio={ratio}
        inner={lock?.inner ? lock.inner.ratio / lock.ratio : undefined}
        onChange={setRect}
      />

      <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
        <Typography id={zoomId} variant="body2">
          Zoom
        </Typography>
        <Slider
          aria-labelledby={zoomId}
          min={1}
          max={MAX_ZOOM}
          step={0.1}
          value={zoomOf(rect, photo)}
          onChange={(_, value) => setRect((r) => zoomCrop(r, value as number, ratio, photo))}
          valueLabelDisplay="auto"
          valueLabelFormat={(v) => `${v.toFixed(1)}×`}
          sx={{ maxWidth: 320 }}
        />
      </Stack>

      <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
        {shape === 'square' && (
          <Box sx={{ textAlign: 'center' }}>
            <CirclePreview url={url} photo={photo} rect={rect} />
            <Typography variant="caption" color="text.secondary">
              A person’s photo on the website
            </Typography>
          </Box>
        )}
        <Typography variant="body2" color="text.secondary" aria-live="polite">
          The cropped photo: {result.width} × {result.height} px.
        </Typography>
      </Stack>
      {warning && <Notice severity="warning">{warning}</Notice>}
      {error && <Notice severity="error">{error}</Notice>}

      <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end' }}>
        <Button onClick={onWholePhoto} disabled={working}>
          {wholePhotoLabel}
        </Button>
        <Button variant="contained" onClick={applyCrop} loading={working}>
          Use crop
        </Button>
      </Stack>
    </Stack>
  )
}

/**
 * The photo with the crop frame: drag it to move it, drag its corner to
 * resize it. Arrow keys move it 1% (Shift: 10%); + and − make it bigger and
 * smaller. Worked out in the photo's own pixels, like the position frame
 * (PositionDialog.tsx).
 */
function CropFrame({
  url,
  photo,
  rect,
  ratio,
  inner,
  onChange,
}: {
  url: string
  photo: { width: number; height: number }
  rect: Rect
  ratio: number | null
  /** The width of the narrowest screen's view, as a fraction of the crop's, drawn centred. */
  inner?: number
  onChange: (rect: Rect) => void
}) {
  const frameRef = useRef<HTMLDivElement>(null)
  const drag = useRef<{
    mode: 'move' | 'resize'
    x: number
    y: number
    start: Rect
    scale: number
  } | null>(null)
  const pct = (n: number, of: number) => `${(n / of) * 100}%`

  useEffect(() => frameRef.current?.focus(), [])

  function start(mode: 'move' | 'resize', event: React.PointerEvent<HTMLElement>) {
    if (event.button !== 0) return
    const box = (
      event.currentTarget.closest('[data-crop-photo]') as HTMLElement
    ).getBoundingClientRect()
    drag.current = {
      mode,
      x: event.clientX,
      y: event.clientY,
      start: rect,
      scale: photo.width / box.width,
    }
    event.currentTarget.setPointerCapture(event.pointerId)
    event.preventDefault()
    event.stopPropagation()
    frameRef.current?.focus()
  }

  function move(event: React.PointerEvent<HTMLElement>) {
    const d = drag.current
    if (!d) return
    const dx = (event.clientX - d.x) * d.scale
    const dy = (event.clientY - d.y) * d.scale
    onChange(
      d.mode === 'move'
        ? moveCrop(d.start, dx, dy, photo.width, photo.height)
        : resizeCrop(
            d.start,
            { width: d.start.width + dx, height: d.start.height + dy },
            ratio,
            photo,
            'top-left',
          ),
    )
  }

  const end = () => {
    drag.current = null
  }

  function onKeyDown(event: React.KeyboardEvent) {
    const step = event.shiftKey ? 0.1 : 0.01
    const arrows: Record<string, [number, number]> = {
      ArrowLeft: [-step * photo.width, 0],
      ArrowRight: [step * photo.width, 0],
      ArrowUp: [0, -step * photo.height],
      ArrowDown: [0, step * photo.height],
    }
    const arrow = arrows[event.key]
    if (arrow) {
      event.preventDefault()
      return onChange(moveCrop(rect, arrow[0], arrow[1], photo.width, photo.height))
    }
    const grow =
      event.key === '+' || event.key === '='
        ? 1.05
        : event.key === '-' || event.key === '−'
          ? 1 / 1.05
          : 0
    if (grow) {
      event.preventDefault()
      onChange(
        resizeCrop(rect, { width: rect.width * grow, height: rect.height * grow }, ratio, photo),
      )
    }
  }

  return (
    <Box
      data-crop-photo
      data-testid="crop-photo"
      sx={{
        position: 'relative',
        mx: 'auto',
        width: `min(100%, calc(${PHOTO_MAX_HEIGHT} * ${photo.width / photo.height}))`,
        aspectRatio: `${photo.width} / ${photo.height}`,
        overflow: 'hidden',
        bgcolor: 'grey.200',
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
          pointerEvents: 'none',
        }}
      />
      <Box
        ref={frameRef}
        role="application"
        aria-roledescription="crop frame"
        aria-label="Crop frame. Move it with the arrow keys; + and − make it bigger and smaller."
        tabIndex={0}
        onKeyDown={onKeyDown}
        onPointerDown={(e) => start('move', e)}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={end}
        sx={{
          position: 'absolute',
          left: pct(rect.left, photo.width),
          top: pct(rect.top, photo.height),
          width: pct(rect.width, photo.width),
          height: pct(rect.height, photo.height),
          border: '2px solid #fff',
          boxShadow: '0 0 0 1px rgba(0,0,0,0.6), 0 0 0 9999px rgba(0,0,0,0.55)',
          cursor: 'move',
          outline: 'none',
          '&:focus-visible': {
            boxShadow: '0 0 0 3px #1976d2, 0 0 0 5px #fff, 0 0 0 9999px rgba(0,0,0,0.55)',
          },
        }}
      >
        {inner !== undefined && (
          <Box
            aria-hidden
            data-testid="crop-inner"
            sx={{
              position: 'absolute',
              top: 0,
              bottom: 0,
              left: `${((1 - inner) / 2) * 100}%`,
              width: `${inner * 100}%`,
              borderLeft: '2px dashed rgba(255,255,255,0.9)',
              borderRight: '2px dashed rgba(255,255,255,0.9)',
              pointerEvents: 'none',
            }}
          />
        )}
        <Box
          aria-hidden
          data-testid="crop-resize"
          onPointerDown={(e) => start('resize', e)}
          onPointerMove={move}
          onPointerUp={end}
          onPointerCancel={end}
          sx={{
            position: 'absolute',
            right: -8,
            bottom: -8,
            width: 16,
            height: 16,
            bgcolor: '#fff',
            border: '1px solid rgba(0,0,0,0.6)',
            cursor: 'nwse-resize',
          }}
        />
      </Box>
    </Box>
  )
}

/** The crop as the website's 144px portrait circle draws it. */
function CirclePreview({
  url,
  photo,
  rect,
}: {
  url: string
  photo: { width: number; height: number }
  rect: Rect
}) {
  const scale = PORTRAIT_SIZE / rect.width
  return (
    <Box
      role="img"
      aria-label="Circle preview at 144 pixels"
      sx={{
        width: PORTRAIT_SIZE,
        height: PORTRAIT_SIZE,
        borderRadius: '50%',
        mx: 'auto',
        backgroundImage: `url("${url}")`,
        backgroundRepeat: 'no-repeat',
        backgroundSize: `${photo.width * scale}px ${photo.height * scale}px`,
        backgroundPosition: `${-rect.left * scale}px ${-rect.top * scale}px`,
        bgcolor: 'grey.200',
      }}
    />
  )
}

/** A blob: URL for the file while it's shown, revoked after. */
function useObjectUrl(file: File): string | null {
  const [url, setUrl] = useState<{ file: File; url: string } | null>(null)
  useEffect(() => {
    const next = URL.createObjectURL(file)
    // Syncing with the browser's blob store: the URL must be made and revoked
    // by the effect, or React's development double mount revokes the one in
    // use. A data: URL instead would put a 50 MB string in the circle's style.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setUrl({ file, url: next })
    return () => URL.revokeObjectURL(next)
  }, [file])
  return url && url.file === file ? url.url : null
}

const TOO_LARGE =
  'The cropped photo is still over 4 MB. Make the crop smaller, or use a smaller photo.'

/**
 * Draws the crop on a canvas at the photo's own resolution (the longest side
 * at most 2400px) and encodes it in the original's type, lowering the
 * quality, then the size, until it is under 4 MB (lib/crop.ts).
 * createImageBitmap applies the EXIF rotation, as the <img> the frame was
 * drawn on does, so the crop lands where the editor put it.
 */
async function renderCrop(source: File, rect: Rect): Promise<File> {
  const bitmap = await createImageBitmap(source, { imageOrientation: 'from-image' })
  try {
    const type = cropType(source.type)
    const size = outputSize(rect)
    const canvas = document.createElement('canvas')
    const encode = (attempt: EncodeAttempt) => {
      canvas.width = attempt.width
      canvas.height = attempt.height
      const context = canvas.getContext('2d')
      if (!context) throw new Error('This browser can’t crop photos.')
      context.imageSmoothingQuality = 'high'
      context.drawImage(
        bitmap,
        rect.left,
        rect.top,
        rect.width,
        rect.height,
        0,
        0,
        attempt.width,
        attempt.height,
      )
      return new Promise<Blob>((resolve, reject) =>
        canvas.toBlob(
          (blob) => (blob ? resolve(blob) : reject(new Error('The crop couldn’t be made.'))),
          type,
          attempt.quality,
        ),
      )
    }
    const fit = await encodeUnderLimit(encodeAttempts(type, size.width, size.height), encode)
    if (!fit) throw new Error(TOO_LARGE)
    return new File([fit.blob], cropFileName(source.name, fit.blob.type), {
      type: fit.blob.type,
      lastModified: Date.now(),
    })
  } finally {
    bitmap.close()
  }
}
