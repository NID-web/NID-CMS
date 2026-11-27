// The closed sets the wire format names by key. They are constants, not
// collections: x-website branches on these keys (`contentType.key === "person"`),
// so an editor renaming or adding one would break pages silently. A new key is
// a code change agreed with the front end.

/** GET /public/content-types, in the legacy CMS's order (27 Nov 2026). */
export const CONTENT_TYPES = [
  { key: 'static', displayName: 'Static Page' },
  { key: 'programme', displayName: 'Programme' },
  { key: 'person', displayName: 'Person' },
  { key: 'campus', displayName: 'Campus' },
  { key: 'news', displayName: 'News' },
  { key: 'event', displayName: 'Event' },
  { key: 'workshop', displayName: 'Workshop' },
  { key: 'notification', displayName: 'Notification' },
  { key: 'student_work', displayName: 'Student Work' },
  { key: 'research_center', displayName: 'Research Center' },
  { key: 'student_award', displayName: 'Student Award' },
  { key: 'library_resource', displayName: 'Library Resource' },
  { key: 'job', displayName: 'Job' },
  { key: 'regulatory_document', displayName: 'Regulatory Document' },
  { key: 'faq', displayName: 'FAQ' },
  { key: 'collaboration', displayName: 'Collaboration' },
  { key: 'discipline', displayName: 'Discipline' },
  { key: 'academic_faculty', displayName: 'Faculty' },
  { key: 'convocation', displayName: 'Convocation' },
  { key: 'event_theme', displayName: 'Event Theme' },
  { key: 'service_centre', displayName: 'Service & Centre' },
  { key: 'lab_and_facilities', displayName: 'Workshop, Lab & Facility' },
] as const

export type ContentTypeKey = (typeof CONTENT_TYPES)[number]['key']

export const contentTypeRef = (key: string) => {
  const found = CONTENT_TYPES.find((t) => t.key === key)
  return { key, displayName: found?.displayName ?? key }
}

/** `template` on a document: `{ id, name }`, the legacy ids kept. */
export const TEMPLATES = [
  { id: 1, name: 'Generic Page' },
  { id: 2, name: 'Campus Detail' },
] as const

export const templateRef = (id: number | null | undefined) =>
  TEMPLATES.find((t) => t.id === id) ?? null

/** Sort orders /public/content-items accepts (legacy OpenAPI enum). */
export const LIST_SORTS = [
  'publishedAt:asc',
  'publishedAt:desc',
  'title:asc',
  'title:desc',
  'orderIndex:asc',
  'orderIndex:desc',
] as const
