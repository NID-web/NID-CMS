import { describe, expect, it } from 'vitest'
import type { Media } from './media'
import {
  INITIAL_UPLOAD,
  startAtCrop,
  uploadBlocked,
  uploadBody,
  uploadReducer,
  type UploadEvent,
  type UploadState,
} from './upload-flow'

const MB = 1024 * 1024

function file(name: string, type: string, size = 1000): File {
  const f = new File(['x'], name, { type })
  // The content doesn't matter here; only what the browser reports.
  Object.defineProperty(f, 'size', { value: size })
  return f
}

const PHOTO = file('campus.jpg', 'image/jpeg', 2 * MB)
const PDF = file('tender_notice-2026.pdf', 'application/pdf')

const MEDIA = { id: 'm1', mediaType: 'IMAGE', originalFilename: 'campus.jpg' } as Media

const run = (...events: UploadEvent[]): UploadState => events.reduce(uploadReducer, INITIAL_UPLOAD)

const choose = (f: File, accept: 'images' | 'documents' | null = null): UploadEvent => ({
  kind: 'choose',
  file: f,
  accept,
})

describe('upload flow', () => {
  it('starts empty and moves to ready with a file the library takes', () => {
    expect(INITIAL_UPLOAD).toEqual({ step: 'empty', rejection: null })
    const state = run(choose(PHOTO))
    expect(state).toMatchObject({ step: 'ready', type: 'IMAGE', errors: {}, failure: null })
  })

  it('refuses a file type, an SVG, a file over its limit and a type the field doesn’t take', () => {
    // A GIF can't be cropped smaller, so over the limit it is refused.
    expect(run(choose(file('big.gif', 'image/gif', 6 * MB)))).toMatchObject({
      step: 'empty',
      rejection: 'Images can be up to 5 MB; this file is 6 MB.',
    })
    expect(run(choose(file('film.mp4', 'video/mp4', 21 * MB)))).toMatchObject({
      rejection: 'Videos can be up to 20 MB; this file is 21 MB.',
    })
    expect(run(choose(file('notes.docx', 'application/msword')))).toMatchObject({
      step: 'empty',
      rejection: expect.stringContaining('isn’t accepted'),
    })
    expect(run(choose(file('logo.svg', 'image/svg+xml')))).toMatchObject({
      rejection: expect.stringContaining('SVG'),
    })
    expect(run(choose(PDF, 'images'))).toMatchObject({
      rejection: 'This field takes images only.',
    })
  })

  it('needs alt text for an image before the upload can start', () => {
    const blocked = run(choose(PHOTO), { kind: 'submit' })
    expect(blocked).toMatchObject({ step: 'ready', errors: { altText: expect.any(String) } })

    // The error follows the typing once shown, and the upload then starts.
    const fixed = uploadReducer(blocked, {
      kind: 'edit',
      field: 'altText',
      value: 'Students at work',
    })
    expect(fixed).toMatchObject({ step: 'ready', errors: {} })
    expect(uploadReducer(fixed, { kind: 'submit' })).toMatchObject({
      step: 'uploading',
      progress: 0,
    })
  })

  it('needs a title for a PDF, suggested from its file name, and no alt text', () => {
    const ready = run(choose(PDF))
    expect(ready).toMatchObject({
      step: 'ready',
      type: 'DOCUMENT',
      fields: { title: 'tender notice 2026' },
    })
    expect(uploadReducer(ready, { kind: 'submit' })).toMatchObject({ step: 'uploading' })

    const cleared = uploadReducer(ready, { kind: 'edit', field: 'title', value: ' ' })
    expect(uploadReducer(cleared, { kind: 'submit' })).toMatchObject({
      step: 'ready',
      errors: { title: expect.any(String) },
    })
  })

  it('tracks progress forward only, then finishes with the new media', () => {
    let state = run(
      choose(PHOTO),
      { kind: 'edit', field: 'altText', value: 'Campus' },
      { kind: 'submit' },
    )
    state = uploadReducer(state, { kind: 'progress', fraction: 0.6 })
    state = uploadReducer(state, { kind: 'progress', fraction: 0.4 })
    expect(state).toMatchObject({ step: 'uploading', progress: 0.6 })
    expect(uploadReducer(state, { kind: 'succeeded', media: MEDIA })).toEqual({
      step: 'done',
      media: MEDIA,
    })
  })

  it('goes back to the form with everything kept after a failure or a cancel', () => {
    const uploading = run(
      choose(PHOTO),
      { kind: 'edit', field: 'altText', value: 'Campus' },
      { kind: 'edit', field: 'credit', value: 'Photo: NID' },
      { kind: 'submit' },
    )
    expect(uploadReducer(uploading, { kind: 'failed', message: 'File too large' })).toMatchObject({
      step: 'ready',
      failure: 'File too large',
      fields: { altText: 'Campus', credit: 'Photo: NID' },
    })
    expect(uploadReducer(uploading, { kind: 'cancelled' })).toMatchObject({
      step: 'ready',
      failure: null,
      fields: { altText: 'Campus' },
    })
  })

  it('keeps what was typed when another file is chosen, but not during an upload', () => {
    const typed = run(choose(PHOTO), { kind: 'edit', field: 'altText', value: 'Campus' })
    const other = file('other.png', 'image/png')
    expect(uploadReducer(typed, choose(other))).toMatchObject({
      file: other,
      fields: { altText: 'Campus' },
    })

    const uploading = uploadReducer(typed, { kind: 'submit' })
    expect(uploadReducer(uploading, choose(other))).toBe(uploading)
    expect(uploadReducer(uploading, { kind: 'edit', field: 'altText', value: 'x' })).toBe(uploading)
    expect(uploadReducer(uploading, { kind: 'clear' })).toBe(uploading)
  })

  it('ignores late events that don’t belong to the current step', () => {
    const ready = run(choose(PHOTO))
    expect(uploadReducer(ready, { kind: 'progress', fraction: 0.5 })).toBe(ready)
    expect(uploadReducer(ready, { kind: 'succeeded', media: MEDIA })).toBe(ready)
    expect(uploadReducer(ready, { kind: 'clear' })).toEqual(INITIAL_UPLOAD)
  })
})

describe('uploadBody', () => {
  it('sends the file and the filled-in details, trimmed, and leaves empty ones out', () => {
    const body = uploadBody(PHOTO, 'IMAGE', {
      altText: '  Students at work ',
      title: '',
      caption: 'Ceramics studio',
      credit: ' ',
    })
    expect(body.get('file')).toBeInstanceOf(File)
    expect(body.get('altText')).toBe('Students at work')
    expect(body.get('caption')).toBe('Ceramics studio')
    expect(body.has('title')).toBe(false)
    expect(body.has('credit')).toBe(false)
  })

  it('never sends alt text for a PDF', () => {
    const body = uploadBody(PDF, 'DOCUMENT', {
      altText: 'left over',
      title: 'Tender',
      caption: '',
      credit: '',
    })
    expect(body.has('altText')).toBe(false)
    expect(body.get('title')).toBe('Tender')
  })
})

describe('the optional crop', () => {
  const CROP = { shape: 'square' as const, rect: { left: 400, top: 0, width: 1614, height: 1614 } }
  const cropped = file('campus-crop.jpg', 'image/jpeg', 900_000)

  it('without one, the original is sent, as before', () => {
    const ready = run(choose(PHOTO), { kind: 'edit', field: 'altText', value: 'Students' })
    expect(ready).toMatchObject({ step: 'ready', file: PHOTO, original: PHOTO, crop: null })
    expect(uploadReducer(ready, { kind: 'submit' })).toMatchObject({
      step: 'uploading',
      file: PHOTO,
    })
  })

  it('with one, the crop is sent; the whole photo brings the original back', () => {
    const withCrop = run(
      choose(PHOTO),
      { kind: 'edit', field: 'altText', value: 'Students' },
      { kind: 'startCrop' },
      { kind: 'cropped', file: cropped, crop: CROP },
    )
    expect(withCrop).toMatchObject({ step: 'ready', file: cropped, original: PHOTO, crop: CROP })
    // What was typed stays through the crop step.
    expect(withCrop).toMatchObject({ fields: { altText: 'Students' } })
    expect(uploadReducer(withCrop, { kind: 'submit' })).toMatchObject({
      step: 'uploading',
      file: cropped,
    })

    const whole = [{ kind: 'startCrop' }, { kind: 'wholePhoto' }].reduce(
      (s, e) => uploadReducer(s, e as UploadEvent),
      withCrop,
    )
    expect(whole).toMatchObject({ step: 'ready', file: PHOTO, crop: null })
  })

  it('a new file forgets the old crop', () => {
    const other = file('kiln.png', 'image/png')
    const next = run(
      choose(PHOTO),
      { kind: 'startCrop' },
      { kind: 'cropped', file: cropped, crop: CROP },
      choose(other),
    )
    expect(next).toMatchObject({ file: other, original: other, crop: null })
  })

  it('offers no crop for a GIF, a video or a document', () => {
    for (const f of [file('a.gif', 'image/gif'), file('a.mp4', 'video/mp4'), PDF]) {
      expect(run(choose(f), { kind: 'startCrop' })).toMatchObject({ step: 'ready' })
    }
  })

  it('takes a photo over the limit, to be cropped smaller; the limit is checked on the result', () => {
    const big = file('big.jpg', 'image/jpeg', 12 * MB)
    const chosen = run(choose(big), { kind: 'edit', field: 'altText', value: 'A kiln' })
    expect(chosen).toMatchObject({ step: 'ready', file: big })
    expect(uploadBlocked(chosen as { file: File })).toBe(
      'Images can be up to 5 MB; this file is 12 MB. Crop it to make it smaller.',
    )
    expect(uploadReducer(chosen, { kind: 'submit' })).toMatchObject({ step: 'ready' })

    const small = uploadReducer(uploadReducer(chosen, { kind: 'startCrop' }), {
      kind: 'cropped',
      file: cropped,
      crop: CROP,
    })
    expect(uploadBlocked(small as { file: File })).toBeNull()
    expect(uploadReducer(small, { kind: 'submit' })).toMatchObject({ step: 'uploading' })
    // Back to the whole photo: blocked again.
    const back = uploadReducer(uploadReducer(small, { kind: 'startCrop' }), { kind: 'wholePhoto' })
    expect(uploadReducer(back, { kind: 'submit' })).toMatchObject({ step: 'ready' })
  })

  it('refuses a photo too large even to open for cropping', () => {
    expect(run(choose(file('huge.jpg', 'image/jpeg', 60 * MB)))).toMatchObject({
      step: 'empty',
      rejection: 'Images can be up to 5 MB; this file is 60 MB.',
    })
  })
})

describe('a photo already in the library', () => {
  const file = new File(['x'], 'dean.jpg', { type: 'image/jpeg' })
  const fields = { altText: 'The dean', title: '', caption: '', credit: 'NID' }

  it('starts at the crop, and uploads the crop with the photo’s own details', () => {
    const cropped = new File(['y'], 'dean-crop.jpg', { type: 'image/jpeg' })
    const crop = { shape: 'square' as const, rect: { left: 0, top: 0, width: 400, height: 400 } }
    const start = startAtCrop({ file, fields })
    expect(start).toMatchObject({ step: 'cropping', original: file, crop: null })
    const ready = uploadReducer(start, { kind: 'cropped', file: cropped, crop })
    expect(uploadReducer(ready, { kind: 'submit' })).toMatchObject({
      step: 'uploading',
      file: cropped,
      fields,
    })
  })
})
