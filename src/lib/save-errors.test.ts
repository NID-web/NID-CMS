import { describe, expect, it } from 'vitest'
import { fixture } from '@/test/fixtures/content'
import { toEditorState } from './content-form'
import { droppedTagsMessage } from './rich-text'
import {
  badRequestMessages,
  checkEditorState,
  contentChangedMessage,
  fieldMessage,
  messagePath,
  placeErrors,
  shownPaths,
} from './save-errors'

describe('messagePath', () => {
  it.each([
    ['sections[2].blocks[0].mediaId must be an image', 'sections[2].blocks[0].mediaId'],
    ['fields.body is required', 'fields.body'],
    ['titleHi is required (send null for no Hindi)', 'titleHi'],
    ['contacts[0].value must be an email address', 'contacts[0].value'],
    ['tagIds[3]: tag 99 not found', 'tagIds[3]'],
    // NestJS's validation pipe writes list positions with dots.
    ['facts.0.label should not be empty', 'facts[0].label'],
    ['links.positions[1].title is required (at most 200 characters)', 'links.positions[1].title'],
  ])('%s → %s', (message, path) => {
    expect(messagePath(message)).toBe(path)
  })

  it('is null for a message that names no part of the page', () => {
    expect(messagePath('Unknown content type "x" in sections')).toBeNull()
    expect(messagePath('No tag with slug "kmc" (sections filter)')).toBeNull()
  })
})

describe('placeErrors', () => {
  const shown = ['title', 'fields.body', 'links.people', 'facts[0].label', 'facts[0]']

  it('puts each message under the closest field shown, and lists the rest', () => {
    expect(
      placeErrors(
        [
          'title is required',
          'links.people[1].personId must be an item id',
          'facts[0].label is required',
          'facts[0].valueHi is required (send null for no Hindi)',
          'sections[2].blocks[0].mediaId must be an image',
          'Something else went wrong',
        ],
        shown,
      ),
    ).toEqual({
      byPath: {
        title: ['title is required'],
        'links.people': ['links.people[1].personId must be an item id'],
        'facts[0].label': ['facts[0].label is required'],
        'facts[0]': ['facts[0].valueHi is required (send null for no Hindi)'],
      },
      general: ['sections[2].blocks[0].mediaId must be an image', 'Something else went wrong'],
    })
  })

  it('doesn’t take "titleHi" for "title"', () => {
    expect(placeErrors(['titleHi is required'], ['title']).general).toEqual(['titleHi is required'])
  })
})

describe('fieldMessage', () => {
  it('drops the path the field already shows', () => {
    expect(fieldMessage('fields.body is required')).toBe('Required')
    expect(fieldMessage('contacts[0].value must be an email address')).toBe(
      'Must be an email address',
    )
    expect(fieldMessage('tagIds[3]: tag 99 not found')).toBe('Tag 99 not found')
  })
})

describe('badRequestMessages', () => {
  it('reads NestJS’s list and single message', () => {
    expect(
      badRequestMessages({ message: ['a', 'b'], error: 'Bad Request', statusCode: 400 }),
    ).toEqual(['a', 'b'])
    expect(badRequestMessages({ message: 'a' })).toEqual(['a'])
    expect(badRequestMessages(undefined)).toEqual([])
  })
})

describe('contentChangedMessage', () => {
  it('says who saved and when, in the doc’s words (cms-guide.md §7.2)', () => {
    const message = contentChangedMessage({
      statusCode: 409,
      reason: 'CONTENT_CHANGED',
      message:
        'This page was changed by Asha Rao at 2026-12-11T05:30:00.000Z. Reload it to see their changes.',
      updatedAt: '2026-12-11T05:30:00.000Z',
      updatedBy: { id: 3, name: 'Asha Rao' },
    })
    expect(message).toMatch(
      /^This page was changed by Asha Rao at .*2026.*\. Reload to see their changes\.$/,
    )
  })

  it('is null for another 409', () => {
    expect(
      contentChangedMessage({ reason: 'CHANGE_PENDING', message: 'Withdraw it first.' }),
    ).toBeNull()
  })
})

describe('checkEditorState', () => {
  const programme = fixture('programme-bachelor-of-design')
  const event = fixture('event-incubation-centre-inauguration')
  const news = fixture('news-phd-admissions-2027')

  it('passes a page as loaded', () => {
    for (const { item, form } of [programme, event, news]) {
      expect(checkEditorState(toEditorState(item, form), form)).toEqual({ byPath: {}, general: [] })
    }
  })

  it('catches what can be checked before sending, under each field', () => {
    const state = toEditorState(news.item, news.form)
    const errors = checkEditorState(
      {
        ...state,
        title: ' ',
        publishedAt: '2026-12-10T00:00:00.000Z',
        expiryAt: '2026-12-01T00:00:00.000Z',
        fields: { ...state.fields, body: '' },
        facts: [{ key: 'f', label: '', value: 'x', labelHi: null, valueHi: null }],
        contacts: [
          {
            key: 'c',
            label: 'Office',
            type: 'EMAIL',
            value: 'not-an-email',
            personName: null,
            labelHi: null,
            personNameHi: null,
          },
        ],
      },
      news.form,
    )
    expect(Object.keys(errors.byPath).sort()).toEqual(
      ['contacts[0].value', 'expiryAt', 'facts[0].label', 'fields.body', 'title'].sort(),
    )
    expect(errors.general).toEqual([])
  })

  it('a schedule needs a campus and a start', () => {
    const state = toEditorState(event.item, event.form)
    const schedules = state.links.schedules
    if (schedules.kind !== 'schedules') throw new Error('expected schedules')
    const errors = checkEditorState(
      {
        ...state,
        links: {
          schedules: {
            kind: 'schedules',
            rows: [{ ...schedules.rows[0], campus: null, startDate: null }],
          },
        },
      },
      event.form,
    )
    expect(Object.keys(errors.byPath).sort()).toEqual([
      'links.schedules[0].campusId',
      'links.schedules[0].startDate',
    ])
  })

  it('a long text can’t gain a tag the website drops, in English or Hindi', () => {
    const state = toEditorState(news.item, news.form)
    const body = state.fields?.body as string
    const errors = checkEditorState(
      {
        ...state,
        fields: { ...state.fields, body: `${body}\n\n<h3>More</h3>`, bodyHi: '<a href="x">और</a>' },
      },
      news.form,
      state,
    )
    expect(errors.byPath).toEqual({
      'fields.body': [`fields.body ${droppedTagsMessage(['h3'])}`],
      'fields.bodyHi': [`fields.bodyHi ${droppedTagsMessage(['a'])}`],
    })
  })

  it('every path it uses has a place on the screen', () => {
    const state = toEditorState(programme.item, programme.form)
    expect(shownPaths(state, programme.form)).toEqual(
      expect.arrayContaining([
        'title',
        'fields.programmeType',
        'links.disciplines',
        'facts[1].value',
      ]),
    )
  })
})
