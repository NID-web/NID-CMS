// Cropping a photo in the browser before it is uploaded. The backend stores
// every file as uploaded and never resizes it (media-storage-implementation.md
// §1), so a crop is a new file, made here and uploaded instead of the
// original. No backend change. Pure: the frame's maths and the size and
// quality rules are tested without a canvas; components/media/CropStep.tsx
// draws and encodes.

import { frameSize, widestShape, type ImageSlot, type Rect } from './image-frames'
import { mediaTypeOf } from './media'

export type CropShape = 'square' | 'wide' | 'banner' | 'free'

export const CROP_SHAPES: readonly { shape: CropShape; label: string; ratio: number | null }[] = [
  // The website cuts a person's circle and a card's square from the same
  // square (cards/PersonCard.tsx, cards/ThumbCard.tsx).
  { shape: 'square', label: 'Square (people and cards)', ratio: 1 },
  { shape: 'wide', label: 'Wide 16:9', ratio: 16 / 9 },
  // The desktop hero, the widest slot (spine/PageHero.tsx HERO_CROP).
  { shape: 'banner', label: 'Banner 2.2:1', ratio: 2.2 },
  { shape: 'free', label: 'Free', ratio: null },
]

export const ratioOf = (shape: CropShape) => CROP_SHAPES.find((s) => s.shape === shape)!.ratio

/**
 * A crop held to the shape a website slot shows a photo in: its widest, as a
 * computer draws it, so the whole crop shows there and nothing is left to
 * position. Narrower screens show the middle of it (the file's position starts
 * at the centre, image-frames.ts CENTRE), and `inner` is the narrowest of
 * them, drawn as an outline in the crop frame. Asked for by NID (Ankit, 24 Dec
 * 2026): a free crop taller than the banner was cut again by the website, so
 * every hero crop needed "Adjust position" after it.
 */
export interface CropLock {
  ratio: number
  /** The slot's widest shape, e.g. "Desktop". */
  label: string
  inner?: { ratio: number; label: string }
}

export function cropLockFor(slot: ImageSlot): CropLock {
  const wide = widestShape(slot)
  const narrow = slot.shapes.reduce((n, shape) => (shape.ratio < n.ratio ? shape : n))
  return {
    ratio: wide.ratio,
    label: wide.label,
    ...(narrow.ratio < wide.ratio ? { inner: { ratio: narrow.ratio, label: narrow.label } } : {}),
  }
}

/** "2.2 : 1", "16 : 9" for 1.78, "1.74 : 1". */
export function ratioLabel(ratio: number): string {
  if (Math.abs(ratio - 16 / 9) < 0.005) return '16 : 9'
  if (Math.abs(ratio - 4 / 3) < 0.005) return '4 : 3'
  return `${Math.round(ratio * 100) / 100} : 1`
}

const MB = 1024 * 1024

/**
 * What a crop may weigh. The backend takes images up to 5 MB, but the CMS's
 * host refuses request bodies over 4.5 MB (docs/DEPLOYMENT.md §5), and the
 * form around the file needs room too.
 */
export const CROP_MAX_BYTES = 4 * MB

/** The longest side of a crop: larger than any slot on the website draws it. */
export const CROP_MAX_SIDE = 2400

/**
 * The largest photo the browser is asked to open for cropping. Over the
 * upload limit is fine (cropping makes it smaller); this only keeps a huge
 * file from stalling the tab.
 */
export const CROP_SOURCE_LIMIT = 50 * MB

/** The smallest crop, in the photo's pixels. */
export const MIN_CROP_SIDE = 32

export const MAX_ZOOM = 8

export const BLURRY = 'This may look blurry on the website.'

/** True for an image the browser can crop: GIFs would lose their animation. */
export function canCrop(file: { name: string; type: string }): boolean {
  return mediaTypeOf(file) === 'IMAGE' && file.type !== 'image/gif' && !/\.gif$/i.test(file.name)
}

const clamp = (n: number, low: number, high: number) => Math.min(high, Math.max(low, n))

/** The crop a shape starts with: the largest of its ratio, centred; Free is the whole photo. */
export function initialCrop(width: number, height: number, ratio: number | null): Rect {
  if (ratio === null) return { left: 0, top: 0, width, height }
  const size = frameSize(width, height, ratio)
  return { left: (width - size.width) / 2, top: (height - size.height) / 2, ...size }
}

/** The crop moved by `dx`, `dy` photo pixels, kept inside the photo. */
export function moveCrop(rect: Rect, dx: number, dy: number, width: number, height: number): Rect {
  return {
    ...rect,
    left: clamp(rect.left + dx, 0, width - rect.width),
    top: clamp(rect.top + dy, 0, height - rect.height),
  }
}

/**
 * The crop at a new size: `ratio` holds its shape (Free takes the height
 * given), within the photo and no smaller than MIN_CROP_SIDE. It grows from
 * its centre, or from its top-left corner when dragged by the opposite one.
 */
export function resizeCrop(
  rect: Rect,
  size: { width: number; height: number },
  ratio: number | null,
  photo: { width: number; height: number },
  anchor: 'centre' | 'top-left' = 'centre',
): Rect {
  let width: number
  let height: number
  if (ratio === null) {
    width = clamp(size.width, Math.min(MIN_CROP_SIDE, photo.width), photo.width)
    height = clamp(size.height, Math.min(MIN_CROP_SIDE, photo.height), photo.height)
  } else {
    const most = frameSize(photo.width, photo.height, ratio).width
    const least = Math.min(most, Math.max(MIN_CROP_SIDE, MIN_CROP_SIDE * ratio))
    width = clamp(size.width, least, most)
    height = width / ratio
  }
  const left = anchor === 'centre' ? rect.left + rect.width / 2 - width / 2 : rect.left
  const top = anchor === 'centre' ? rect.top + rect.height / 2 - height / 2 : rect.top
  return {
    width,
    height,
    left: clamp(left, 0, photo.width - width),
    top: clamp(top, 0, photo.height - height),
  }
}

/** The largest crop with this crop's shape: zoom 1. */
function widest(rect: Rect, photo: { width: number; height: number }) {
  return frameSize(photo.width, photo.height, rect.width / rect.height)
}

/** How far in the crop is: 1 is the largest of its shape, MAX_ZOOM the smallest offered. */
export function zoomOf(rect: Rect, photo: { width: number; height: number }): number {
  return clamp(widest(rect, photo).width / rect.width, 1, MAX_ZOOM)
}

/** The crop at a zoom, about its centre and keeping its shape. */
export function zoomCrop(
  rect: Rect,
  zoom: number,
  ratio: number | null,
  photo: { width: number; height: number },
): Rect {
  const most = widest(rect, photo)
  const z = clamp(zoom, 1, MAX_ZOOM)
  return resizeCrop(rect, { width: most.width / z, height: most.height / z }, ratio, photo)
}

/**
 * The crop in another shape: the same zoom, about the same centre. Free
 * keeps the crop as it is.
 */
export function reshapeCrop(
  rect: Rect,
  ratio: number | null,
  photo: { width: number; height: number },
): Rect {
  if (ratio === null) return rect
  const zoom = zoomOf(rect, photo)
  const size = frameSize(photo.width, photo.height, ratio)
  return resizeCrop(rect, { width: size.width / zoom, height: size.height / zoom }, ratio, photo)
}

/** The crop in whole pixels, as drawn and as the warning measures it. */
export function roundCrop(rect: Rect): Rect {
  return {
    left: Math.round(rect.left),
    top: Math.round(rect.top),
    width: Math.max(1, Math.round(rect.width)),
    height: Math.max(1, Math.round(rect.height)),
  }
}

/** The file's size in pixels: the crop's own, with the longest side at most CROP_MAX_SIDE. */
export function outputSize(rect: Rect, maxSide = CROP_MAX_SIDE) {
  const scale = Math.min(1, maxSide / Math.max(rect.width, rect.height))
  return {
    width: Math.max(1, Math.round(rect.width * scale)),
    height: Math.max(1, Math.round(rect.height * scale)),
  }
}

/**
 * Warns, never blocks: a square under 300 × 300 (a 144px portrait on a
 * sharp screen wants 288) or a banner under 1100px wide (the desktop hero
 * is drawn 1038px wide, spine/PageHero.tsx `sizes`).
 */
export function cropWarning(shape: CropShape, rect: Rect): string | null {
  const { width, height } = roundCrop(rect)
  if (shape === 'square' && (width < 300 || height < 300)) return BLURRY
  if (shape === 'banner' && width < 1100) return BLURRY
  return null
}

export type CropType = 'image/jpeg' | 'image/png' | 'image/webp'

/** JPEG stays JPEG; PNG and WebP keep their type, and so their transparency. */
export function cropType(mime: string): CropType {
  return mime === 'image/png' || mime === 'image/webp' ? mime : 'image/jpeg'
}

const EXTENSION: Record<CropType, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
}

/**
 * The original name with "-crop" before the extension. If the browser
 * couldn't write the type asked for (`written`), the extension follows what
 * it wrote.
 */
export function cropFileName(name: string, written?: string): string {
  const match = /^(.*?)(\.[^./\\]+)?$/.exec(name)!
  const base = match[1] || 'photo'
  const ext = match[2] ?? ''
  const wanted = written && written in EXTENSION ? EXTENSION[written as CropType] : null
  const sameKind =
    !wanted || (wanted === 'jpg' ? /^\.jpe?g$/i.test(ext) : ext.toLowerCase() === `.${wanted}`)
  return `${base}-crop${sameKind ? ext : `.${wanted}`}`
}

export interface EncodeAttempt {
  width: number
  height: number
  /** For JPEG and WebP; PNG has none. */
  quality?: number
}

const QUALITIES = [0.9, 0.85, 0.8, 0.75]
const SHRINK = 0.85

/**
 * The tries, in order, to get a crop under CROP_MAX_BYTES: first lower the
 * quality (JPEG and WebP, not below 0.75), then the size, 15% at a time.
 */
export function encodeAttempts(type: CropType, width: number, height: number): EncodeAttempt[] {
  const attempts: EncodeAttempt[] =
    type === 'image/png'
      ? [{ width, height }]
      : QUALITIES.map((quality) => ({ width, height, quality }))
  const quality = type === 'image/png' ? undefined : QUALITIES[QUALITIES.length - 1]
  for (let scale = SHRINK; Math.max(width, height) * scale >= 200; scale *= SHRINK) {
    attempts.push({
      width: Math.max(1, Math.round(width * scale)),
      height: Math.max(1, Math.round(height * scale)),
      ...(quality !== undefined && { quality }),
    })
  }
  return attempts
}

/**
 * Encodes with each attempt in turn until one is under `max`; null if none
 * is. `encode` is the canvas's (CropStep.tsx), so this runs in tests with a
 * stand-in.
 */
export async function encodeUnderLimit<B extends { size: number }>(
  attempts: readonly EncodeAttempt[],
  encode: (attempt: EncodeAttempt) => Promise<B>,
  max = CROP_MAX_BYTES,
): Promise<{ blob: B; attempt: EncodeAttempt } | null> {
  for (const attempt of attempts) {
    const blob = await encode(attempt)
    if (blob.size <= max) return { blob, attempt }
  }
  return null
}
