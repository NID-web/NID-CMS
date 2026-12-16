// The media library's rules as the CMS shows them. The backend checks every
// one of them again on upload (media-storage-implementation.md §7); the CMS
// checks first so the editor hears why before waiting for a 20 MB upload.

import type { components, operations } from '@/lib/api/schema'

export type Media = components['schemas']['MediaDto']
export type MediaDetail = components['schemas']['MediaDetailDto']
export type MediaUsage = components['schemas']['MediaUsageDto']
export type MediaType = Media['mediaType']
export type MediaListQuery = NonNullable<operations['MediaController_list']['parameters']['query']>

/**
 * What a media field takes. Thumbnails and images in blocks take images,
 * the hero images and videos, a LINK block's file a document (cms-guide.md §7.4).
 */
export type MediaAccept = 'images' | 'videos' | 'documents' | 'visual'

export const ACCEPTED_TYPES: Record<MediaAccept, readonly MediaType[]> = {
  images: ['IMAGE'],
  videos: ['VIDEO'],
  documents: ['DOCUMENT'],
  visual: ['IMAGE', 'VIDEO'],
}

export const ACCEPT_LABEL: Record<MediaAccept, string> = {
  images: 'images',
  videos: 'videos',
  documents: 'documents',
  visual: 'images and videos',
}

export const TYPE_LABEL: Record<MediaType, string> = {
  IMAGE: 'Image',
  VIDEO: 'Video',
  DOCUMENT: 'Document',
}

export const TYPE_PLURAL: Record<MediaType, string> = {
  IMAGE: 'Images',
  VIDEO: 'Videos',
  DOCUMENT: 'Documents',
}

export const MEDIA_TYPES: readonly MediaType[] = ['IMAGE', 'VIDEO', 'DOCUMENT']

const MB = 1024 * 1024

// media-storage-implementation.md §1: the backend refuses anything larger (413).
export const SIZE_LIMIT: Record<MediaType, number> = {
  IMAGE: 5 * MB,
  VIDEO: 20 * MB,
  DOCUMENT: 10 * MB,
}

// §7 "What the upload checks": JPEG, PNG, WebP, GIF, MP4 and PDF, nothing else.
const MIME_TYPES: Record<string, MediaType> = {
  'image/jpeg': 'IMAGE',
  'image/png': 'IMAGE',
  'image/webp': 'IMAGE',
  'image/gif': 'IMAGE',
  'video/mp4': 'VIDEO',
  'application/pdf': 'DOCUMENT',
}

const EXTENSIONS: Record<string, MediaType> = {
  jpg: 'IMAGE',
  jpeg: 'IMAGE',
  png: 'IMAGE',
  webp: 'IMAGE',
  gif: 'IMAGE',
  mp4: 'VIDEO',
  pdf: 'DOCUMENT',
}

/** The file picker's `accept` attribute for a field. */
export function acceptAttribute(accept: MediaAccept | null): string {
  const types = accept ? ACCEPTED_TYPES[accept] : MEDIA_TYPES
  return Object.entries(MIME_TYPES)
    .filter(([, type]) => types.includes(type))
    .map(([mime]) => mime)
    .join(',')
}

/**
 * The library type a file will get, from what the browser says about it, or
 * null if the backend won't take it. Only a guess to check early: the backend
 * reads the file's first bytes (§7).
 */
export function mediaTypeOf(file: { name: string; type: string }): MediaType | null {
  if (file.type) return MIME_TYPES[file.type] ?? null
  const extension = file.name.split('.').pop()?.toLowerCase() ?? ''
  return EXTENSIONS[extension] ?? null
}

const ACCEPTED_FORMATS = 'JPEG, PNG, WebP or GIF images, MP4 videos or PDF documents'

/** Why this kind of file can't go in this field, or null if it can. */
export function rejectType(
  file: { name: string; type: string },
  accept: MediaAccept | null = null,
): string | null {
  const type = mediaTypeOf(file)
  if (!type) {
    // §7: "SVG is not accepted: it can carry scripts."
    if (file.type === 'image/svg+xml' || /\.svg$/i.test(file.name)) {
      return 'SVG files aren’t accepted, because they can carry scripts. Save it as PNG instead.'
    }
    return `This file type isn’t accepted. Upload ${ACCEPTED_FORMATS}.`
  }
  if (accept && !ACCEPTED_TYPES[accept].includes(type)) {
    return `This field takes ${ACCEPT_LABEL[accept]} only.`
  }
  return null
}

/** Why this file is too large to upload (§1), or null if it isn't. */
export function rejectSize(file: { name: string; type: string; size: number }): string | null {
  const type = mediaTypeOf(file)
  if (!type || file.size <= SIZE_LIMIT[type]) return null
  return `${TYPE_PLURAL[type]} can be up to ${formatBytes(SIZE_LIMIT[type])}; this file is ${formatBytes(file.size)}.`
}

/** Why this file can't be uploaded here, or null if it can (as far as the CMS can tell). */
export function rejectFile(
  file: { name: string; type: string; size: number },
  accept: MediaAccept | null = null,
): string | null {
  return rejectType(file, accept) ?? rejectSize(file)
}

export interface MediaFields {
  altText: string
  title: string
  caption: string
  credit: string
}

export const EMPTY_FIELDS: MediaFields = { altText: '', title: '', caption: '', credit: '' }

export type MediaFieldErrors = Partial<Record<'altText' | 'title', string>>

// docs/archive/payload-knowledge.md: the old CMS's help text for alt text.
export const ALT_TEXT_HELP = 'What the image shows. Required.'
export const ALT_TEXT_VIDEO_HELP = 'What the video shows. Required.'
export const TITLE_DOCUMENT_HELP =
  'The link text the website shows, e.g. “Tender notice: Hostel renovation 2026”. Required.'

/**
 * media-storage-implementation.md §2: alt text for images and videos, a title
 * for PDFs. The backend refuses an upload or an edit without them (400).
 */
export function checkMediaFields(type: MediaType, fields: MediaFields): MediaFieldErrors {
  const errors: MediaFieldErrors = {}
  if (type !== 'DOCUMENT' && !fields.altText.trim()) {
    errors.altText =
      type === 'IMAGE' ? 'Describe what the image shows.' : 'Describe what the video shows.'
  }
  if (type === 'DOCUMENT' && !fields.title.trim()) {
    errors.title = 'Give the document a title: it’s the link text on the website.'
  }
  return errors
}

/** A file's details as the form edits them; null from the backend is an empty box. */
export function fieldsOf(
  media: Pick<Media, 'altText' | 'title' | 'caption' | 'credit'>,
): MediaFields {
  return {
    altText: media.altText ?? '',
    title: media.title ?? '',
    caption: media.caption ?? '',
    credit: media.credit ?? '',
  }
}

/**
 * The PATCH body: only what changed (§7: "Fields left out stay as they are;
 * an empty string clears an optional field"). Text is trimmed.
 */
export function changedFields(
  media: Pick<Media, 'altText' | 'title' | 'caption' | 'credit'>,
  fields: MediaFields,
): Partial<MediaFields> {
  const before = fieldsOf(media)
  const changes: Partial<MediaFields> = {}
  for (const key of Object.keys(fields) as (keyof MediaFields)[]) {
    const value = fields[key].trim()
    if (value !== before[key]) changes[key] = value
  }
  return changes
}

// §7 GET /cms/media/:id: how a page uses the file.
export const USED_AS_LABEL: Record<MediaUsage['usedAs'], string> = {
  THUMBNAIL: 'Thumbnail',
  HERO: 'Hero',
  GALLERY: 'Gallery',
  DOCUMENT: 'Document',
  HERO_CAROUSEL: 'Hero slider',
  SECTION_BLOCK: 'In a section',
  SEO_IMAGE: 'Sharing image',
  COLLABORATION_LOGO: 'Logo',
}

/** "845 KB", "4.2 MB". */
export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < MB) return `${Math.round(bytes / 1024)} KB`
  const mb = bytes / MB
  return `${mb < 10 ? mb.toFixed(1).replace(/\.0$/, '') : Math.round(mb)} MB`
}

/** The name to show for a file: its title, else its original file name. */
export const mediaName = (media: Pick<Media, 'title' | 'originalFilename'>) =>
  media.title?.trim() || media.originalFilename

// The library's search, type and page, kept in the URL like the item lists
// (lib/content-list.ts). §7: limit defaults to 24.
export interface MediaListState {
  search: string
  type: MediaType | ''
  page: number
}

export const MEDIA_PAGE_SIZE = 24

interface ParamsLike {
  get(name: string): string | null
}

export function parseMediaState(params: ParamsLike): MediaListState {
  const type = params.get('type')
  const page = params.get('page')
  const pageNo = page && /^\d+$/.test(page) ? Number(page) : 1
  return {
    search: params.get('search') ?? '',
    type: MEDIA_TYPES.includes(type as MediaType) ? (type as MediaType) : '',
    page: Number.isSafeInteger(pageNo) && pageNo > 0 ? pageNo : 1,
  }
}

export function mediaStateToSearch(state: MediaListState): string {
  const params = new URLSearchParams()
  if (state.search.trim()) params.set('search', state.search)
  if (state.type) params.set('type', state.type)
  if (state.page > 1) params.set('page', String(state.page))
  const search = params.toString()
  return search ? `?${search}` : ''
}

export function toMediaQuery(state: MediaListState, limit = MEDIA_PAGE_SIZE): MediaListQuery {
  const query: MediaListQuery = { page: state.page, limit }
  const search = state.search.trim()
  if (search) query.search = search
  if (state.type) query.type = state.type
  return query
}

/**
 * Who a change to a file reaches (§7 GET /cms/media/:id `usages`): a page
 * using it twice (thumbnail and hero) counts once. Up to `named` titles, then
 * "and N more". For the position popup, where the change is the photo's.
 */
export function usageSummary(
  usages: readonly Pick<MediaUsage, 'contentItemId' | 'title'>[],
  named = 5,
): { line: string; names: string | null } {
  const pages = [...new Map(usages.map((u) => [u.contentItemId, u.title])).values()]
  if (!pages.length) return { line: 'Not used on any page yet.', names: null }
  const line =
    pages.length === 1
      ? 'Used on 1 page. It will change.'
      : `Used on ${pages.length} pages. They will all change.`
  const shown = pages.slice(0, named)
  const more = pages.length - shown.length
  const names = more
    ? `${shown.join(', ')} and ${more} more.`
    : shown.length > 1
      ? `${shown.slice(0, -1).join(', ')} and ${shown[shown.length - 1]}.`
      : `${shown[0]}.`
  return { line, names }
}
