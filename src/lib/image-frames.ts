// Which part of a photo the website shows in each of its slots, and the
// position (the file's focal point, media-storage-implementation.md §2) that
// moves it. Pure, so the maths and the shapes are tested without a browser.
//
// x-website draws every image with `object-fit: cover` and
// `object-position: X% Y%`, where X and Y are the file's focal point
// (NID-web src/components/home/TileImage.tsx). So the "focal point" is really
// where the slot sits in the photo's free space: 0 = flush left or top,
// 1 = flush right or bottom. These functions use that meaning, not "the point
// to centre on".

export interface Focal {
  x: number
  y: number
}

/** A rectangle in the photo's own pixels. */
export interface Rect {
  left: number
  top: number
  width: number
  height: number
}

/** media-storage-implementation.md §2: no position means the centre. */
export const CENTRE: Focal = { x: 0.5, y: 0.5 }

// A pixel or less of free space is none: a rounding error, not
// something to move.
const NO_FREE_SPACE = 1

const clamp01 = (n: number) => Math.min(1, Math.max(0, n))
const round2 = (n: number) => Math.round(n * 100) / 100

/** The largest rectangle of ratio `ratio` (width ÷ height) that fits a W × H photo. */
export function frameSize(width: number, height: number, ratio: number) {
  return width / height > ratio
    ? { width: height * ratio, height }
    : { width, height: width / ratio }
}

/**
 * What a slot of ratio `ratio` shows of a W × H photo: the largest
 * `ratio`-shaped rectangle that fits, offset by `focal.x` of the free width
 * and `focal.y` of the free height, as `object-fit: cover` does.
 */
export function frameFor(width: number, height: number, ratio: number, focal: Focal): Rect {
  const size = frameSize(width, height, ratio)
  return {
    left: clamp01(focal.x) * (width - size.width),
    top: clamp01(focal.y) * (height - size.height),
    ...size,
  }
}

/** Which axes a slot of this ratio can move along in this photo. */
export function freeAxes(width: number, height: number, ratio: number) {
  const size = frameSize(width, height, ratio)
  return {
    x: width - size.width > NO_FREE_SPACE,
    y: height - size.height > NO_FREE_SPACE,
  }
}

/** True when a slot of this ratio shows the whole photo, so there is nothing to move. */
export function showsWholePhoto(width: number, height: number, ratio: number): boolean {
  const free = freeAxes(width, height, ratio)
  return !free.x && !free.y
}

/**
 * The position that puts a slot of ratio `ratio` with its top-left corner at
 * (`left`, `top`): the offset over the free space, clamped to 0–1 and rounded
 * to 2 decimals. An axis with no free space keeps `current`, so dragging a
 * banner up and down doesn't reset where a square card sits across.
 */
export function focalFromFrame(
  width: number,
  height: number,
  ratio: number,
  left: number,
  top: number,
  current: Focal,
): Focal {
  const size = frameSize(width, height, ratio)
  const freeWidth = width - size.width
  const freeHeight = height - size.height
  return {
    x: freeWidth > NO_FREE_SPACE ? round2(clamp01(left / freeWidth)) : current.x,
    y: freeHeight > NO_FREE_SPACE ? round2(clamp01(top / freeHeight)) : current.y,
  }
}

/** The position after a step of `dx`, `dy` (fractions), only along axes that can move. */
export function nudge(
  focal: Focal,
  dx: number,
  dy: number,
  free: { x: boolean; y: boolean },
): Focal {
  return {
    x: free.x ? round2(clamp01(focal.x + dx)) : focal.x,
    y: free.y ? round2(clamp01(focal.y + dy)) : focal.y,
  }
}

export const sameFocal = (a: Focal, b: Focal) => a.x === b.x && a.y === b.y

/** "the centre", "30% across, 20% down". */
export function describeFocal(focal: Focal): string {
  if (sameFocal(focal, CENTRE)) return 'the centre'
  return `${Math.round(focal.x * 100)}% across, ${Math.round(focal.y * 100)}% down`
}

// ---------------------------------------------------------------------------
// The shapes of each slot on the website. Each cites the NID-web file it was
// read from (origin/main, 16 Dec 2026), so a change on the website can be
// followed here.

export interface Shape {
  /** What the editor reads under the preview. */
  label: string
  /** Width ÷ height. */
  ratio: number
  /** Drawn as a circle (a portrait). */
  round?: boolean
}

export interface ImageSlot {
  /** Names the slot in the popup's title, e.g. "Hero". */
  name: string
  shapes: readonly Shape[]
}

// spine/PageHero.tsx HERO_CROP and sections/PrimaryTemplate.tsx: aspect-[4/3],
// tablet:aspect-video, laptop:aspect-[2/1], desktop:aspect-[2.2/1].
const HERO: ImageSlot = {
  name: 'Hero',
  shapes: [
    { label: 'Phone', ratio: 4 / 3 },
    { label: 'Tablet', ratio: 16 / 9 },
    { label: 'Laptop', ratio: 2 },
    { label: 'Desktop', ratio: 2.2 },
  ],
}

// home/tiles/HeroTile.tsx: a square tile below tablet (square="max-tablet"),
// one grid row tall from tablet up, "the 2.07:1 strip" (STAGE-0-NOTES §128).
const HOME_HERO: ImageSlot = {
  name: 'Hero',
  shapes: [
    { label: 'Phone', ratio: 1 },
    { label: 'Tablet and up', ratio: 2.07 },
  ],
}

// sections/StudentWorkDeck.tsx: the stage is aspect-[1038/597], and its
// slides are the record's hero images (lib/content/editorial.ts StudentWorkCard).
const STUDENT_WORK_HERO: ImageSlot = {
  name: 'Hero',
  shapes: [{ label: 'Slide', ratio: 1038 / 597 }],
}

// sections/TextSection.tsx: aspect-[684/330] below a section's text, and
// aspect-[684/430] in the layout with the image beside it.
const IMAGE_BLOCK: ImageSlot = {
  name: 'Image',
  shapes: [
    { label: 'Section', ratio: 684 / 330 },
    { label: 'Section, beside text', ratio: 684 / 430 },
  ],
}

// cards/ThumbCard.tsx (aspect-square), cards/ArchiveRow.tsx (size-16, size-20)
// and the student work tiles in sections/StudentWorkDeck.tsx (aspect-square).
const THUMBNAIL: ImageSlot = {
  name: 'Thumbnail',
  shapes: [{ label: 'Card', ratio: 1 }],
}

// cards/PersonCard.tsx Portrait (size-36 rounded-full, 144px), home/tiles/
// QuoteTile.tsx (the Director's avatar, size-12 rounded-full, from the
// directors-message page's thumbnail: lib/content/home-adapters.ts
// directorFrom) and lib/content/getPage.ts PORTRAIT (/people/visitor, whose
// page is president-of-india in page-config.ts), drawn by the same Portrait.
const PORTRAIT: ImageSlot = {
  name: 'Thumbnail',
  shapes: [{ label: 'Portrait', ratio: 1, round: true }],
}

/** Media → file details: no slot, so the shapes the website uses most. */
export const LIBRARY_SLOT: ImageSlot = {
  name: 'Photo',
  shapes: [
    { label: 'Square', ratio: 1 },
    { label: 'Circle', ratio: 1, round: true },
    { label: '4:3', ratio: 4 / 3 },
    { label: '16:9', ratio: 16 / 9 },
    { label: '2.2:1', ratio: 2.2 },
  ],
}

/** Pages whose thumbnail the website draws as a portrait circle. */
const PORTRAIT_PAGES = new Set(['directors-message', 'president-of-india'])

export type ImageField = 'thumbnail' | 'hero' | 'imageBlock'

/**
 * What a media field offers for the position: the slot's shapes (with a note
 * on when the website shows it), or why there is none.
 */
export type SlotChoice = { slot: ImageSlot; note?: string } | { note: string }

export const HERO_PERSON =
  'Shown at the top of a faculty member’s own page. Other people have no page of their own, so theirs isn’t shown. The round photo is the Thumbnail.'
export const HERO_NOT_SHOWN_DIRECTOR =
  'The website doesn’t show this. The Director’s photo is the Thumbnail of the Director’s page.'

/** The slot an image field fills on the website, for a page of this type and slug. */
export function slotFor(field: ImageField, typeKey: string, slug: string): SlotChoice {
  switch (field) {
    case 'imageBlock':
      return { slot: IMAGE_BLOCK }
    case 'thumbnail':
      return { slot: typeKey === 'person' || PORTRAIT_PAGES.has(slug) ? PORTRAIT : THUMBNAIL }
    case 'hero':
      // lib/content/getFaculty.ts getFacultyMember, drawn by PageHero
      // (STAGE-0-NOTES §198). Only the faculty list's people have a page.
      if (typeKey === 'person') return { slot: HERO, note: HERO_PERSON }
      // app/[locale]/about/directors-message/page.tsx: "no hero, no key-info
      // rail, no pattern tiles". The Director's photo is the person record's
      // (the "Director" section's CONTENT_REFERENCE, page-config.ts).
      if (slug === 'directors-message') return { note: HERO_NOT_SHOWN_DIRECTOR }
      if (slug === 'home') return { slot: HOME_HERO }
      if (typeKey === 'student_work') return { slot: STUDENT_WORK_HERO }
      return { slot: HERO }
  }
}

/** The widest shape: the frame the editor drags first. */
export function widestShape(slot: ImageSlot): Shape {
  return slot.shapes.reduce((wide, shape) => (shape.ratio > wide.ratio ? shape : wide))
}

/** True when a photo has a known size, so its position can be set. */
export function hasSize(media: {
  width?: number | null
  height?: number | null
}): media is { width: number; height: number } {
  return !!media.width && !!media.height && media.width > 0 && media.height > 0
}
