import { describe, expect, it } from 'vitest'
import {
  BLURRY,
  canCrop,
  CROP_MAX_BYTES,
  cropFileName,
  cropLockFor,
  cropType,
  cropWarning,
  encodeAttempts,
  encodeUnderLimit,
  initialCrop,
  MAX_ZOOM,
  moveCrop,
  outputSize,
  ratioLabel,
  reshapeCrop,
  resizeCrop,
  zoomCrop,
  zoomOf,
} from './crop'
import { slotFor } from './image-frames'

const PHOTO = { width: 2421, height: 1614 }

describe('the crop frame', () => {
  it('starts as the largest of its shape, centred; Free is the whole photo', () => {
    expect(initialCrop(2000, 1000, 1)).toEqual({ left: 500, top: 0, width: 1000, height: 1000 })
    expect(initialCrop(1000, 2000, 2)).toEqual({ left: 0, top: 750, width: 1000, height: 500 })
    expect(initialCrop(2000, 1000, null)).toEqual({ left: 0, top: 0, width: 2000, height: 1000 })
  })

  it('moves inside the photo only', () => {
    const square = initialCrop(2000, 1000, 1)
    expect(moveCrop(square, -9999, 50, 2000, 1000)).toEqual({ ...square, left: 0, top: 0 })
    expect(moveCrop(square, 9999, 0, 2000, 1000)).toMatchObject({ left: 1000 })
  })

  it('resizes about its centre, keeping its shape, within the photo', () => {
    const square = initialCrop(2000, 1000, 1)
    const smaller = resizeCrop(square, { width: 500, height: 0 }, 1, { width: 2000, height: 1000 })
    expect(smaller).toEqual({ left: 750, top: 250, width: 500, height: 500 })
    // Never larger than the photo allows, never smaller than 32px.
    expect(
      resizeCrop(square, { width: 5000, height: 0 }, 1, { width: 2000, height: 1000 }),
    ).toEqual(square)
    expect(
      resizeCrop(square, { width: 1, height: 1 }, 1, { width: 2000, height: 1000 }).width,
    ).toBe(32)
  })

  it('resizes from the top-left corner when dragged by the bottom-right one', () => {
    const rect = { left: 100, top: 100, width: 400, height: 400 }
    expect(
      resizeCrop(rect, { width: 600, height: 0 }, 1, { width: 2000, height: 1000 }, 'top-left'),
    ).toEqual({ left: 100, top: 100, width: 600, height: 600 })
  })

  it('Free takes any width and height', () => {
    const rect = { left: 0, top: 0, width: 400, height: 400 }
    expect(resizeCrop(rect, { width: 300, height: 120 }, null, PHOTO, 'top-left')).toEqual({
      left: 0,
      top: 0,
      width: 300,
      height: 120,
    })
  })

  it('zooms about its centre, from 1 (the largest) to MAX_ZOOM', () => {
    const square = initialCrop(PHOTO.width, PHOTO.height, 1)
    expect(zoomOf(square, PHOTO)).toBe(1)
    const zoomed = zoomCrop(square, 2, 1, PHOTO)
    expect(zoomed.width).toBeCloseTo(807)
    expect(zoomed.left + zoomed.width / 2).toBeCloseTo(PHOTO.width / 2)
    expect(zoomOf(zoomed, PHOTO)).toBeCloseTo(2)
    expect(zoomOf(zoomCrop(square, 99, 1, PHOTO), PHOTO)).toBe(MAX_ZOOM)
  })

  it('keeps the zoom and centre in another shape', () => {
    const square = zoomCrop(initialCrop(PHOTO.width, PHOTO.height, 1), 2, 1, PHOTO)
    const banner = reshapeCrop(square, 2.2, PHOTO)
    expect(banner.width / banner.height).toBeCloseTo(2.2)
    expect(zoomOf(banner, PHOTO)).toBeCloseTo(2)
    expect(banner.top + banner.height / 2).toBeCloseTo(square.top + square.height / 2)
    expect(reshapeCrop(square, null, PHOTO)).toBe(square)
  })
})

describe('the file a crop makes', () => {
  it('is drawn at the photo’s own resolution, the longest side at most 2400px', () => {
    expect(outputSize({ left: 0, top: 0, width: 1200, height: 800 })).toEqual({
      width: 1200,
      height: 800,
    })
    expect(outputSize({ left: 0, top: 0, width: 4800, height: 2000 })).toEqual({
      width: 2400,
      height: 1000,
    })
  })

  it('warns, without blocking, when it may look blurry', () => {
    const rect = (width: number, height: number) => ({ left: 0, top: 0, width, height })
    expect(cropWarning('square', rect(299.6, 299.6))).toBeNull() // rounds to 300
    expect(cropWarning('square', rect(299, 299))).toBe(BLURRY)
    expect(cropWarning('banner', rect(1099, 500))).toBe(BLURRY)
    expect(cropWarning('banner', rect(1100, 500))).toBeNull()
    expect(cropWarning('wide', rect(200, 112))).toBeNull()
    expect(cropWarning('free', rect(100, 100))).toBeNull()
  })

  it('keeps JPEG, PNG and WebP; GIFs aren’t cropped', () => {
    expect(cropType('image/jpeg')).toBe('image/jpeg')
    expect(cropType('image/png')).toBe('image/png')
    expect(cropType('image/webp')).toBe('image/webp')
    expect(canCrop({ name: 'a.jpg', type: 'image/jpeg' })).toBe(true)
    expect(canCrop({ name: 'a.gif', type: 'image/gif' })).toBe(false)
    expect(canCrop({ name: 'a.gif', type: '' })).toBe(false)
    expect(canCrop({ name: 'a.pdf', type: 'application/pdf' })).toBe(false)
  })

  it('is named after the original, with -crop before the extension', () => {
    expect(cropFileName('director.jpg')).toBe('director-crop.jpg')
    expect(cropFileName('IMG_2041.JPEG', 'image/jpeg')).toBe('IMG_2041-crop.JPEG')
    expect(cropFileName('logo.png', 'image/png')).toBe('logo-crop.png')
    expect(cropFileName('photo')).toBe('photo-crop')
    expect(cropFileName('my.photo.webp')).toBe('my.photo-crop.webp')
    // The browser wrote PNG where WebP was asked for (Safari).
    expect(cropFileName('art.webp', 'image/png')).toBe('art-crop.png')
  })
})

describe('keeping a crop under 4 MB', () => {
  it('lowers a JPEG’s quality from 0.9 to 0.75, then its size', () => {
    const attempts = encodeAttempts('image/jpeg', 2400, 1600)
    expect(attempts.slice(0, 4)).toEqual([
      { width: 2400, height: 1600, quality: 0.9 },
      { width: 2400, height: 1600, quality: 0.85 },
      { width: 2400, height: 1600, quality: 0.8 },
      { width: 2400, height: 1600, quality: 0.75 },
    ])
    expect(attempts[4]).toEqual({ width: 2040, height: 1360, quality: 0.75 })
    expect(attempts.every((a) => (a.quality ?? 1) >= 0.75)).toBe(true)
    expect(attempts.at(-1)!.width).toBeLessThan(attempts[4].width)
  })

  it('has no quality to lower for PNG: only the size', () => {
    const attempts = encodeAttempts('image/png', 1000, 1000)
    expect(attempts[0]).toEqual({ width: 1000, height: 1000 })
    expect(attempts[1]).toEqual({ width: 850, height: 850 })
    expect(attempts.some((a) => 'quality' in a)).toBe(false)
  })

  it('stops at the first try under the limit, checked on the result', async () => {
    const tried: number[] = []
    // A stand-in encoder: 1.5 MB per megapixel at 0.9, less at lower quality.
    const encode = async (a: { width: number; height: number; quality?: number }) => {
      tried.push(a.quality ?? 1)
      return { size: ((a.width * a.height) / 1e6) * 1.5e6 * ((a.quality ?? 1) / 0.9) }
    }
    const fit = await encodeUnderLimit(encodeAttempts('image/jpeg', 2400, 1600), encode)
    expect(fit!.blob.size).toBeLessThanOrEqual(CROP_MAX_BYTES)
    expect(fit!.attempt).toEqual({ width: 2040, height: 1360, quality: 0.75 })
    expect(tried).toEqual([0.9, 0.85, 0.8, 0.75, 0.75])

    const tooBig = async () => ({ size: CROP_MAX_BYTES + 1 })
    expect(await encodeUnderLimit(encodeAttempts('image/png', 300, 300), tooBig)).toBeNull()
  })
})

describe('cropLockFor', () => {
  const slotOf = (choice: ReturnType<typeof slotFor>) => {
    if (!('slot' in choice)) throw new Error('no slot')
    return choice.slot
  }

  it('holds a page hero to the desktop banner, with the phone’s 4:3 inside it', () => {
    expect(cropLockFor(slotOf(slotFor('hero', 'person', 'kaushik-chakraborty')))).toEqual({
      ratio: 2.2,
      label: 'Desktop',
      inner: { ratio: 4 / 3, label: 'Phone' },
    })
  })

  it('holds the home hero to its strip, with the phone’s square inside it', () => {
    expect(cropLockFor(slotOf(slotFor('hero', 'static', 'home')))).toEqual({
      ratio: 2.07,
      label: 'Tablet and up',
      inner: { ratio: 1, label: 'Phone' },
    })
  })

  it('draws nothing inside a slot of one shape', () => {
    const lock = cropLockFor(slotOf(slotFor('hero', 'student_work', 'a-work')))
    expect(lock.ratio).toBeCloseTo(1038 / 597)
    expect(lock.inner).toBeUndefined()
  })
})

describe('ratioLabel', () => {
  it('names the shapes editors know', () => {
    expect(ratioLabel(2.2)).toBe('2.2 : 1')
    expect(ratioLabel(16 / 9)).toBe('16 : 9')
    expect(ratioLabel(4 / 3)).toBe('4 : 3')
    expect(ratioLabel(1038 / 597)).toBe('1.74 : 1')
  })
})
