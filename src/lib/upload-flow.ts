// One upload, step by step: pick a file, fill in its details, send it, see
// the result. A reducer, so every step can be tested without a browser; the
// <UploadForm> runs the request and feeds the events in.
//
// media-storage-implementation.md §2–3: the details are asked for at upload,
// alt text for images and videos and a title for PDFs, because if they aren't
// asked for then they never get written (docs/archive/payload-knowledge.md).

import {
  checkMediaFields,
  EMPTY_FIELDS,
  mediaTypeOf,
  rejectFile,
  type Media,
  type MediaAccept,
  type MediaFieldErrors,
  type MediaFields,
  type MediaType,
} from './media'

export interface ChosenFile {
  file: File
  type: MediaType
  fields: MediaFields
  /** Shown once the editor has tried to upload, so an empty form isn't all red. */
  errors: MediaFieldErrors
}

export type UploadState =
  | { step: 'empty'; rejection: string | null }
  | ({ step: 'ready'; failure: string | null } & ChosenFile)
  | ({ step: 'uploading'; progress: number } & ChosenFile)
  | { step: 'done'; media: Media }

export type UploadEvent =
  | { kind: 'choose'; file: File; accept: MediaAccept | null }
  | { kind: 'edit'; field: keyof MediaFields; value: string }
  | { kind: 'submit' }
  | { kind: 'progress'; fraction: number }
  | { kind: 'succeeded'; media: Media }
  | { kind: 'failed'; message: string }
  | { kind: 'cancelled' }
  | { kind: 'clear' }

export const INITIAL_UPLOAD: UploadState = { step: 'empty', rejection: null }

/** A suggested title for a document: its file name without the extension. */
function titleFromName(name: string): string {
  return name
    .replace(/\.[^.]+$/, '')
    .replace(/[_-]+/g, ' ')
    .trim()
}

export function uploadReducer(state: UploadState, event: UploadEvent): UploadState {
  switch (event.kind) {
    case 'choose': {
      // A new file can't replace one on its way up.
      if (state.step === 'uploading') return state
      const rejection = rejectFile(event.file, event.accept)
      const type = mediaTypeOf(event.file)
      if (rejection || !type) return { step: 'empty', rejection }
      // What was typed for the previous file stays: picking the right file
      // after the wrong one shouldn't wipe the alt text.
      const fields = state.step === 'ready' ? state.fields : EMPTY_FIELDS
      return {
        step: 'ready',
        file: event.file,
        type,
        fields:
          type === 'DOCUMENT' && !fields.title
            ? { ...fields, title: titleFromName(event.file.name) }
            : fields,
        errors: {},
        failure: null,
      }
    }
    case 'edit': {
      if (state.step !== 'ready') return state
      const fields = { ...state.fields, [event.field]: event.value }
      // Once shown, errors follow the typing, so they go away when fixed.
      const errors = Object.keys(state.errors).length ? checkMediaFields(state.type, fields) : {}
      return { ...state, fields, errors }
    }
    case 'submit': {
      if (state.step !== 'ready') return state
      const errors = checkMediaFields(state.type, state.fields)
      if (Object.keys(errors).length) return { ...state, errors, failure: null }
      return {
        step: 'uploading',
        file: state.file,
        type: state.type,
        fields: state.fields,
        errors: {},
        progress: 0,
      }
    }
    case 'progress':
      if (state.step !== 'uploading') return state
      return { ...state, progress: Math.min(1, Math.max(state.progress, event.fraction)) }
    case 'succeeded':
      if (state.step !== 'uploading') return state
      return { step: 'done', media: event.media }
    case 'failed':
      // Back to the form with everything kept, to fix and try again.
      if (state.step !== 'uploading') return state
      return { ...chosen(state), step: 'ready', failure: event.message }
    case 'cancelled':
      if (state.step !== 'uploading') return state
      return { ...chosen(state), step: 'ready', failure: null }
    case 'clear':
      return state.step === 'uploading' ? state : INITIAL_UPLOAD
  }
}

function chosen(state: ChosenFile): ChosenFile {
  return { file: state.file, type: state.type, fields: state.fields, errors: state.errors }
}

/** The multipart body of POST /cms/media (§7): the file and the details filled in. */
export function uploadBody(file: File, type: MediaType, fields: MediaFields): FormData {
  const body = new FormData()
  body.append('file', file)
  // §2: alt text isn't used for PDFs. Empty optional fields are left out.
  const values: Partial<MediaFields> = {
    altText: type === 'DOCUMENT' ? '' : fields.altText,
    title: fields.title,
    caption: fields.caption,
    credit: fields.credit,
  }
  for (const [name, value] of Object.entries(values)) {
    const text = value?.trim()
    if (text) body.append(name, text)
  }
  return body
}
