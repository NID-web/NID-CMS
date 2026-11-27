import type { Field } from 'payload'
import type { ContentTypeKey } from './types'

// `detail` is the per-content-type record beside a document's sections. One
// spec per type drives BOTH the admin fields (detailFields) and the wire
// serialiser (src/wire/serialise.ts), so the two cannot drift.
//
// Shapes read from one live record of each type on 27 Nov 2026. Dates are
// kept as text, because the legacy API sends them in more than one format
// ("2026-09-15T00:00:00.000Z", and plain strings on workshops) and the parity
// check compares them as sent.
//
//   text | textarea | number   a scalar, sent as is (null when empty)
//   card | cards              a relation to other content, sent as CardRef(s)
//   cardId                    a relation sent as the target's numeric wire id
//   schedules                 the event's dates, also the event card's eventDates

export type DetailKind = 'text' | 'textarea' | 'number' | 'card' | 'cards' | 'cardId' | 'schedules'

export interface DetailField {
  name: string
  kind: DetailKind
  /** For card/cards/cardId: which content type the relation may point at. */
  of?: ContentTypeKey
}

const t = (name: string): DetailField => ({ name, kind: 'text' })
const long = (name: string): DetailField => ({ name, kind: 'textarea' })
const num = (name: string): DetailField => ({ name, kind: 'number' })
const card = (name: string, of: ContentTypeKey): DetailField => ({ name, kind: 'card', of })
const cards = (name: string, of: ContentTypeKey): DetailField => ({ name, kind: 'cards', of })
const cardId = (name: string, of: ContentTypeKey): DetailField => ({ name, kind: 'cardId', of })

/** A type missing here has `detail: null` (static pages). An empty list still
 *  sends `{ contentItemId }`, as the legacy API does for service centres. */
export const DETAIL_SPEC: Partial<Record<ContentTypeKey, DetailField[]>> = {
  campus: [
    t('address'),
    t('mapEmbedUrl'),
    num('hostelCapacity'),
    t('campusSize'),
    num('establishedYear'),
    cards('disciplines', 'discipline'),
    cards('serviceCentres', 'service_centre'),
    cards('labAndFacilities', 'lab_and_facilities'),
  ],
  person: [t('designation'), t('department'), long('bio'), t('email'), t('phone'), num('batchYear'), t('currentRole')],
  discipline: [
    t('seats'),
    t('shortName'),
    long('studentWorkDescription'),
    card('faculty', 'academic_faculty'),
    cards('campuses', 'campus'),
    cards('facultyMembers', 'person'),
    cards('studentWorks', 'student_work'),
  ],
  student_work: [num('programmeId'), cardId('disciplineContentItemId', 'discipline'), t('studentName')],
  student_award: [t('awardName'), num('awardYear'), card('recipient', 'person')],
  event: [t('registrationLink'), t('liveStreamLink'), { name: 'schedules', kind: 'schedules' }],
  news: [long('body')],
  programme: [
    t('programmeType'),
    t('duration'),
    long('eligibility'),
    long('curriculumOverview'),
    t('partnerInstitution'),
    t('collaborationCountry'),
    cards('campuses', 'campus'),
  ],
  research_center: [long('about')],
  collaboration: [
    t('partnerName'),
    t('partnerType'),
    t('country'),
    t('collaborationType'),
    t('startDate'),
    t('endDate'),
    long('description'),
    t('logoMediaId'),
    t('websiteUrl'),
  ],
  academic_faculty: [t('email'), t('shortName')],
  workshop: [
    t('callForProposalOpenDate'),
    t('abstractSubmissionDate'),
    t('selectionAnnouncementDate'),
    t('symposiumStartDate'),
    t('symposiumEndDate'),
    t('applyLink'),
  ],
  notification: [t('notificationType'), t('priority')],
  library_resource: [t('resourceType'), t('accessType'), t('publisher'), t('externalLink')],
  job: [t('positionTitle'), t('department'), cardId('campusContentItemId', 'campus'), t('applicationDeadline'), t('applicationLink')],
  regulatory_document: [t('documentCategory'), t('issuingAuthority'), t('referenceNumber')],
  faq: [t('question'), long('answer')],
  convocation: [t('convocationNumber'), t('convocationDate'), t('convocationTime'), long('message')],
  event_theme: [
    long('description'),
    ...['colour1', 'colour2', 'colour3', 'colour4', 'colour5', 'motif1', 'motif2', 'motif3'].map(t),
  ],
  service_centre: [],
  lab_and_facilities: [],
}

/** The group field that holds a type's detail: `detail_campus`, … */
export const detailGroupName = (key: string) => `detail_${key}`

const toPayloadField = (f: DetailField): Field => {
  switch (f.kind) {
    case 'text':
      return { name: f.name, type: 'text' }
    case 'textarea':
      return { name: f.name, type: 'textarea' }
    case 'number':
      return { name: f.name, type: 'number' }
    case 'card':
    case 'cardId':
      return { name: f.name, type: 'relationship', relationTo: 'content', filterOptions: { contentType: { equals: f.of } } }
    case 'cards':
      return {
        name: f.name,
        type: 'relationship',
        relationTo: 'content',
        hasMany: true,
        filterOptions: { contentType: { equals: f.of } },
      }
    case 'schedules':
      return {
        name: f.name,
        type: 'array',
        fields: [
          { name: 'campus', type: 'relationship', relationTo: 'content', filterOptions: { contentType: { equals: 'campus' } } },
          { name: 'venue', type: 'text' },
          { name: 'startDate', type: 'text', required: true },
          { name: 'endDate', type: 'text' },
        ],
      }
  }
}

/** One group per type with a spec, shown only on documents of that type. */
export const detailFields = (): Field[] =>
  Object.entries(DETAIL_SPEC)
    .filter(([, spec]) => spec.length > 0)
    .map(([key, spec]) => ({
      name: detailGroupName(key),
      type: 'group',
      label: 'Details',
      admin: { condition: (data) => data?.contentType === key },
      fields: spec.map(toPayloadField),
    }))
