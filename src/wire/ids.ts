// The wire format's ids are numbers (media ids are strings). Imported rows
// keep the old CMS's id in `legacyId`; rows made here get one derived from
// Payload's own id, offset so the two ranges cannot meet. Legacy ids on
// 27 Nov 2026 are all below 10,000.

/** Documents and site records: Payload's serial id, offset. */
export const NEW_DOC_ID_OFFSET = 100_000

/** Array and block rows (sections, blocks, menu items), whose Payload ids are
 *  strings. Hashed into a range above every document id. */
const NEW_ROW_ID_OFFSET = 1_000_000_000

export function docWireId(doc: { id: number | string; legacyId?: number | null }): number {
  if (typeof doc.legacyId === 'number') return doc.legacyId
  return NEW_DOC_ID_OFFSET + Number(doc.id)
}

/** FNV-1a, 31 bits: stable across deploys, which a counter would not be. */
function hash31(s: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return (h >>> 0) % 1_000_000_000
}

export function rowWireId(row: { id?: string | null; legacyId?: number | null }): number {
  if (typeof row.legacyId === 'number') return row.legacyId
  return NEW_ROW_ID_OFFSET + hash31(String(row.id ?? ''))
}

export function mediaWireId(media: { id: number | string; legacyId?: string | null }): string {
  return media.legacyId?.trim() || `media-${media.id}`
}
