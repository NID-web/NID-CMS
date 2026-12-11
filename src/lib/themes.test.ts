import { describe, expect, it } from 'vitest'
import {
  checkTheme,
  emptyThemeForm,
  isColour,
  pickerValue,
  saveTheme,
  themeForm,
  withActive,
  type Theme,
} from './themes'

const IMAGE = {
  id: 'm-1',
  url: 'https://example.invalid/peacock.png',
  altText: 'Peacock',
  title: null,
  caption: null,
  mimeType: 'image/png',
  width: 100,
  height: 100,
  focal: null,
}

const PEACOCK: Theme = {
  id: 3,
  name: 'Peacock',
  isActive: true,
  description: 'Blues and greens',
  colour1: '#005A61',
  colour2: '#005B55',
  colour3: '#185C3E',
  colour4: '#52437B',
  colour5: '#674816',
  motif1: { name: 'peacock', image: null },
  motif2: { name: null, image: IMAGE },
  motif3: { name: 'feather', image: null },
}

describe('colours', () => {
  it('takes #RRGGBB only', () => {
    expect(isColour('#005A61')).toBe(true)
    expect(isColour('#005a61')).toBe(true)
    expect(isColour('005A61')).toBe(false)
    expect(isColour('#05A')).toBe(false)
    expect(isColour('#005A6G')).toBe(false)
  })

  it('gives the colour input something it can show', () => {
    expect(pickerValue('#005A61')).toBe('#005a61')
    expect(pickerValue('teal')).toBe('#000000')
  })
})

describe('saveTheme', () => {
  it('sends a loaded theme back as it was: names, image ids, capitals', () => {
    expect(saveTheme(themeForm(PEACOCK))).toEqual({
      name: 'Peacock',
      description: 'Blues and greens',
      isActive: true,
      colour1: '#005A61',
      colour2: '#005B55',
      colour3: '#185C3E',
      colour4: '#52437B',
      colour5: '#674816',
      motif1: { name: 'peacock' },
      motif2: { mediaId: 'm-1' },
      motif3: { name: 'feather' },
    })
  })

  it('switches on or off without touching the rest', () => {
    expect(withActive(PEACOCK, false)).toEqual({
      ...saveTheme(themeForm(PEACOCK)),
      isActive: false,
    })
  })

  it('stores colours in capitals and an empty description as null', () => {
    const form = themeForm(PEACOCK)
    form.colours.colour1 = '#abcdef'
    form.description = '  '
    expect(saveTheme(form)).toMatchObject({ colour1: '#ABCDEF', description: null })
  })
})

describe('checkTheme', () => {
  it('passes a complete theme', () => {
    expect(checkTheme(themeForm(PEACOCK))).toEqual({})
  })

  it('names each bad colour, missing name and empty motif', () => {
    const form = emptyThemeForm()
    form.colours.colour2 = '#12345'
    form.colours.colour4 = 'red'
    form.motifs.motif3 = { kind: 'image', image: null }
    expect(checkTheme(form)).toEqual({
      name: 'Required',
      colour2: 'A colour like #005A61',
      colour4: 'A colour like #005A61',
      motif1: 'Give the artwork’s name',
      motif2: 'Give the artwork’s name',
      motif3: 'Choose an image',
    })
  })
})
