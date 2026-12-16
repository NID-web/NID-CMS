import { describe, expect, it } from 'vitest'
import {
  CENTRE,
  describeFocal,
  focalFromFrame,
  frameFor,
  freeAxes,
  HERO_NOT_SHOWN_DIRECTOR,
  HERO_PERSON,
  LIBRARY_SLOT,
  nudge,
  showsWholePhoto,
  slotFor,
  widestShape,
  type SlotChoice,
} from './image-frames'

const shapesOf = (choice: SlotChoice) =>
  'slot' in choice ? choice.slot.shapes.map((s) => [s.label, +s.ratio.toFixed(3), !!s.round]) : []

describe('frameFor', () => {
  it('puts a square in a 16:9 photo across the free width', () => {
    // 1600 × 900: the square is 900 wide, 700 px free.
    expect(frameFor(1600, 900, 1, CENTRE)).toEqual({ left: 350, top: 0, width: 900, height: 900 })
    expect(frameFor(1600, 900, 1, { x: 0, y: 0.5 })).toMatchObject({ left: 0, top: 0 })
    expect(frameFor(1600, 900, 1, { x: 1, y: 0.5 })).toMatchObject({ left: 700, top: 0 })
  })

  it('puts a 2:1 slot in a square photo down the free height', () => {
    expect(frameFor(1000, 1000, 2, CENTRE)).toEqual({ left: 0, top: 250, width: 1000, height: 500 })
    expect(frameFor(1000, 1000, 2, { x: 0.5, y: 1 })).toMatchObject({ top: 500 })
  })

  it('puts a 2.2:1 banner in a portrait photo', () => {
    // 900 × 1600: the banner is the full width, 900 / 2.2 tall.
    const frame = frameFor(900, 1600, 2.2, { x: 0.5, y: 0.25 })
    expect(frame.width).toBe(900)
    expect(frame.height).toBeCloseTo(409.09, 2)
    expect(frame.top).toBeCloseTo(0.25 * (1600 - 900 / 2.2), 6)
    expect(frame.left).toBe(0)
  })

  it('clamps a position outside 0–1', () => {
    expect(frameFor(1600, 900, 1, { x: 2, y: -1 })).toMatchObject({ left: 700, top: 0 })
  })
})

describe('focalFromFrame', () => {
  it('turns an offset into a fraction of the free space, rounded to 2 decimals', () => {
    expect(focalFromFrame(1600, 900, 1, 233, 0, CENTRE)).toEqual({ x: 0.33, y: 0.5 })
  })

  it('clamps at both edges', () => {
    expect(focalFromFrame(1600, 900, 1, -50, 0, CENTRE)).toEqual({ x: 0, y: 0.5 })
    expect(focalFromFrame(1600, 900, 1, 9999, 0, CENTRE)).toEqual({ x: 1, y: 0.5 })
    expect(focalFromFrame(1000, 1000, 2, 0, -10, CENTRE)).toEqual({ x: 0.5, y: 0 })
    expect(focalFromFrame(1000, 1000, 2, 0, 600, CENTRE)).toEqual({ x: 0.5, y: 1 })
  })

  it('keeps the current value on an axis with no free space', () => {
    expect(focalFromFrame(1600, 900, 1, 350, 123, { x: 0.2, y: 0.8 })).toEqual({ x: 0.5, y: 0.8 })
    expect(focalFromFrame(1000, 1000, 2, 400, 250, { x: 0.1, y: 0.9 })).toEqual({ x: 0.1, y: 0.5 })
  })

  it('round-trips with frameFor', () => {
    for (const [w, h, r] of [
      [1600, 900, 1],
      [1000, 1000, 2],
      [900, 1600, 2.2],
      [2421, 1614, 1],
    ] as const) {
      for (const focal of [
        { x: 0, y: 0 },
        { x: 0.25, y: 0.75 },
        { x: 1, y: 1 },
      ]) {
        const frame = frameFor(w, h, r, focal)
        const back = focalFromFrame(w, h, r, frame.left, frame.top, focal)
        expect(back).toEqual(focal)
      }
    }
  })
})

describe('free space', () => {
  it('knows when a shape shows the whole photo', () => {
    expect(showsWholePhoto(1600, 900, 16 / 9)).toBe(true)
    expect(showsWholePhoto(1601, 900, 16 / 9)).toBe(true) // one pixel isn’t worth moving
    expect(showsWholePhoto(1600, 900, 1)).toBe(false)
    expect(freeAxes(1600, 900, 1)).toEqual({ x: true, y: false })
    expect(freeAxes(1600, 900, 2.2)).toEqual({ x: false, y: true })
  })

  it('nudges only along the axes that move, within 0–1', () => {
    expect(nudge({ x: 0.5, y: 0.5 }, 0.1, 0.1, { x: true, y: false })).toEqual({ x: 0.6, y: 0.5 })
    expect(nudge({ x: 0.95, y: 0.02 }, 0.1, -0.1, { x: true, y: true })).toEqual({ x: 1, y: 0 })
    // No floating-point drift from repeated 1% steps.
    let focal = { x: 0.5, y: 0.5 }
    for (let i = 0; i < 7; i++) focal = nudge(focal, 0.01, 0, { x: true, y: true })
    expect(focal.x).toBe(0.57)
  })

  it('describes a position in words', () => {
    expect(describeFocal(CENTRE)).toBe('the centre')
    expect(describeFocal({ x: 0.3, y: 0.25 })).toBe('30% across, 25% down')
  })
})

describe('slotFor: the shapes of each slot on the website', () => {
  it('a hero is 4:3, 16:9, 2:1 and 2.2:1 (PageHero.tsx HERO_CROP)', () => {
    expect(shapesOf(slotFor('hero', 'programme', 'bachelor-of-design'))).toEqual([
      ['Phone', 1.333, false],
      ['Tablet', 1.778, false],
      ['Laptop', 2, false],
      ['Desktop', 2.2, false],
    ])
    expect(shapesOf(slotFor('hero', 'static', 'about'))).toHaveLength(4)
  })

  it('home’s hero is square, then about 2.07:1 (HeroTile.tsx)', () => {
    expect(shapesOf(slotFor('hero', 'static', 'home'))).toEqual([
      ['Phone', 1, false],
      ['Tablet and up', 2.07, false],
    ])
  })

  it('a student work’s hero is 1038:597 (StudentWorkDeck.tsx)', () => {
    expect(shapesOf(slotFor('hero', 'student_work', 'a-chair'))).toEqual([['Slide', 1.739, false]])
  })

  it('an image block is 684:330 and 684:430 (TextSection.tsx)', () => {
    expect(shapesOf(slotFor('imageBlock', 'static', 'about'))).toEqual([
      ['Section', 2.073, false],
      ['Section, beside text', 1.591, false],
    ])
  })

  it('a thumbnail is square, and a circle for people and the portrait pages', () => {
    expect(shapesOf(slotFor('thumbnail', 'news', 'phd-admissions'))).toEqual([['Card', 1, false]])
    expect(shapesOf(slotFor('thumbnail', 'student_work', 'a-chair'))).toEqual([['Card', 1, false]])
    for (const [type, slug] of [
      ['person', 'yaatra-khan'],
      ['static', 'directors-message'],
      ['static', 'president-of-india'],
    ]) {
      expect(shapesOf(slotFor('thumbnail', type, slug))).toEqual([['Portrait', 1, true]])
    }
  })

  it('a person’s hero has the hero’s shapes, and says whose page shows it', () => {
    const choice = slotFor('hero', 'person', 'yaatra-khan')
    expect(choice).toMatchObject({ note: HERO_PERSON })
    expect(shapesOf(choice)).toEqual(shapesOf(slotFor('hero', 'static', 'history')))
  })

  it('the Director’s page hero isn’t shown on the website', () => {
    expect(slotFor('hero', 'static', 'directors-message')).toEqual({
      note: HERO_NOT_SHOWN_DIRECTOR,
    })
  })

  it('the library offers the common shapes; the frame starts in the widest', () => {
    expect(LIBRARY_SLOT.shapes.map((s) => s.label)).toEqual([
      'Square',
      'Circle',
      '4:3',
      '16:9',
      '2.2:1',
    ])
    expect(widestShape(LIBRARY_SLOT).label).toBe('2.2:1')
    const hero = slotFor('hero', 'programme', 'x')
    expect('slot' in hero && widestShape(hero.slot).label).toBe('Desktop')
  })
})
