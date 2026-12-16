import { describe, expect, it } from 'vitest'
import { fixture, FIXTURES } from '@/test/fixtures/content'
import {
  emptyFields,
  emptySeo,
  fieldNames,
  isChanged,
  seoFromPage,
  toEditorState,
  toSaveBody,
  type EditorState,
  type ItemRef,
  type LinkValue,
  type SaveBody,
  withMediaFocal,
} from './content-form'

// cms-guide.md §7.3 "From GET to PUT", on real pages.

const load = (name: (typeof FIXTURES)[number]) => {
  const { item, form } = fixture(name)
  const state = toEditorState(item, form)
  return { item, form, state, save: (s: EditorState = state) => toSaveBody(s, form, item) }
}

// Every part of SaveCmsContentItemDto: §7.2 "a missing part is an error (400)".
const PARTS: (keyof SaveBody)[] = [
  'expectedUpdatedAt',
  'title',
  'titleHi',
  'summary',
  'summaryHi',
  'publishedAt',
  'expiryAt',
  'isFeatured',
  'orderIndex',
  'departmentId',
  'thumbnailMediaId',
  'hero',
  'fields',
  'links',
  'sections',
  'facts',
  'contacts',
  'tagIds',
  'seo',
]

/** Every string in a value, wherever it sits. */
function strings(value: unknown, out: string[] = []): string[] {
  if (typeof value === 'string') out.push(value)
  else if (Array.isArray(value)) value.forEach((v) => strings(v, out))
  else if (value && typeof value === 'object') Object.values(value).forEach((v) => strings(v, out))
  return out
}

/** The words of a page: every text and its Hindi, as the GET gives them. */
function texts(item: ReturnType<typeof fixture>['item']): string[] {
  const t = [item.title, item.titleHi, item.summary, item.summaryHi]
  for (const s of item.sections) {
    t.push(s.title, s.titleHi)
    for (const b of s.blocks) t.push(b.text, b.textHi, b.url)
  }
  for (const f of item.facts) t.push(f.label, f.labelHi, f.value, f.valueHi)
  for (const c of item.contacts) t.push(c.label, c.labelHi, c.value, c.personName, c.personNameHi)
  if (item.seo) t.push(...strings({ ...item.seo, ogImage: null }))
  if (item.fields) t.push(...strings(item.fields))
  return t.filter((v): v is string => typeof v === 'string' && v !== '')
}

/** The leaf paths where two values differ: "facts[0].labelHi". */
function differences(a: unknown, b: unknown, path = ''): string[] {
  const isObject = (v: unknown) => v !== null && typeof v === 'object'
  if (!isObject(a) || !isObject(b)) return Object.is(a, b) ? [] : [path]
  const keys = new Set([...Object.keys(a as object), ...Object.keys(b as object)])
  return [...keys].flatMap((key) => {
    const next = Array.isArray(a) ? `${path}[${key}]` : path ? `${path}.${key}` : key
    return differences(
      (a as Record<string, unknown>)[key],
      (b as Record<string, unknown>)[key],
      next,
    )
  })
}

/** Every Hindi box the editor shows, typed in: what a Hindi editor can reach. */
function everyHindiChanged(state: EditorState): EditorState {
  const hi = (value: string | null) => `${value ?? ''} (हिन्दी)`
  const links = Object.fromEntries(
    Object.entries(state.links).map(([name, link]): [string, LinkValue] => {
      if (link.kind === 'people')
        return [
          name,
          { ...link, rows: link.rows.map((r) => ({ ...r, roleLabelHi: hi(r.roleLabelHi) })) },
        ]
      if (link.kind === 'positions')
        return [name, { ...link, rows: link.rows.map((r) => ({ ...r, titleHi: hi(r.titleHi) })) }]
      return [name, link]
    }),
  )
  return {
    ...state,
    titleHi: hi(state.titleHi),
    summaryHi: hi(state.summaryHi),
    fields:
      state.fields &&
      Object.fromEntries(
        Object.entries(state.fields).map(([key, value]) => [
          key,
          key.endsWith('Hi') ? hi(value as string | null) : value,
        ]),
      ),
    links,
    facts: state.facts.map((f) => ({ ...f, labelHi: hi(f.labelHi), valueHi: hi(f.valueHi) })),
    contacts: state.contacts.map((c) => ({
      ...c,
      labelHi: hi(c.labelHi),
      personNameHi: hi(c.personNameHi),
    })),
    seo: state.seo && {
      ...state.seo,
      metaTitleHi: hi(state.seo.metaTitleHi),
      metaDescriptionHi: hi(state.seo.metaDescriptionHi),
      keywordsHi: hi(state.seo.keywordsHi),
      ogTitleHi: hi(state.seo.ogTitleHi),
      ogDescriptionHi: hi(state.seo.ogDescriptionHi),
    },
  }
}

describe.each(FIXTURES)('GET → PUT: %s', (name) => {
  it('sends every part, and nothing the PUT doesn’t take', () => {
    expect(Object.keys(load(name).save()).sort()).toEqual([...PARTS].sort())
  })

  it('saving without changes sends back the same content', () => {
    const { item, form, save } = load(name)
    const body = save()

    expect(body.expectedUpdatedAt).toBe(item.updatedAt)
    expect(body).toMatchObject({
      title: item.title,
      titleHi: item.titleHi ?? null,
      summary: item.summary ?? null,
      summaryHi: item.summaryHi ?? null,
      publishedAt: item.publishedAt ?? null,
      expiryAt: item.expiryAt ?? null,
      isFeatured: item.isFeatured,
      orderIndex: item.orderIndex ?? null,
      departmentId: item.department?.id,
      thumbnailMediaId: item.thumbnail?.id ?? null,
      tagIds: item.tags.map((t) => t.id),
    })

    // Hero: the same files in the same order.
    expect(body.hero?.mediaIds ?? null).toEqual(item.hero ? item.hero.media.map((m) => m.id) : null)

    // Fields: exactly /form's, each as loaded (null kept for a page without its own row).
    const loadedFields = item.fields ?? null
    if (loadedFields === null || !form.hasFields) expect(body.fields).toBeNull()
    else {
      expect(Object.keys(body.fields ?? {}).sort()).toEqual(fieldNames(form).sort())
      for (const key of fieldNames(form))
        expect(body.fields?.[key]).toEqual(loadedFields[key] ?? null)
    }

    // Links: the editable ones, as ids.
    const editable = form.links.filter((l) => l.editable).map((l) => l.name)
    expect(Object.keys(body.links).sort()).toEqual(editable.sort())

    // Sections: every one, in order, with every block's text and target.
    expect(body.sections).toHaveLength(item.sections.length)
    body.sections.forEach((section, i) => {
      const loaded = item.sections[i]
      expect(section).toMatchObject({
        sectionType: loaded.sectionType,
        title: loaded.title ?? null,
        titleHi: loaded.titleHi ?? null,
        isEnabled: loaded.isEnabled,
      })
      if (loaded.structured) {
        const s = loaded.structured
        expect(section.structured).toMatchObject({
          contentTypeKey: s.contentType.key,
          mode: s.mode,
        })
        expect(section.structured?.resultLimit ?? null).toEqual(s.resultLimit ?? null)
        if (s.mode === 'CURATED')
          expect(section.structured?.itemIds).toEqual(s.items.map((x) => x.id))
        else
          expect(section.structured).toMatchObject({
            filter: s.filter ?? null,
            sort: s.sort ?? null,
          })
      } else {
        expect(section.blocks).toEqual(
          loaded.blocks.map((b) => ({
            blockType: b.blockType,
            text: b.text ?? null,
            ...((b.blockType === 'TEXT' || b.blockType === 'LINK') && { textHi: b.textHi ?? null }),
            mediaId: b.media?.id ?? null,
            itemId: b.item?.id ?? null,
            url: b.url ?? null,
          })),
        )
      }
    })

    expect(body.facts).toEqual(
      item.facts.map((f) => ({
        label: f.label,
        value: f.value,
        labelHi: f.labelHi ?? null,
        valueHi: f.valueHi ?? null,
      })),
    )
    expect(body.contacts).toEqual(
      item.contacts.map((c) => ({
        label: c.label,
        type: c.type,
        value: c.value,
        personName: c.personName ?? null,
        labelHi: c.labelHi ?? null,
        personNameHi: c.personNameHi ?? null,
      })),
    )
    if (item.seo) {
      const { ogImage, ...seo } = item.seo
      expect(body.seo).toEqual({ ...seo, ogImageMediaId: ogImage?.id ?? null })
    } else expect(body.seo).toBeNull()

    // And, whatever the shape: no word of the page, English or Hindi, is lost.
    const sent = new Set(strings(body))
    for (const text of texts(item)) expect(sent.has(text), text.slice(0, 60)).toBe(true)
  })

  it('a change to the Hindi only changes only Hi values in the PUT', () => {
    // §11.1 point 4: a Hindi editor may change no English; the backend
    // compares the save with the page and answers 403 otherwise.
    const { state, save } = load(name)
    const before = save()
    const after = save(everyHindiChanged(state))
    const changed = differences(before, after)
    expect(changed.length).toBeGreaterThan(0)
    for (const path of changed) expect(path, path).toMatch(/Hi$/)
  })

  it('isn’t changed until something is', () => {
    const { item, form, state } = load(name)
    expect(isChanged(state, toEditorState(item, form))).toBe(false)
    expect(isChanged({ ...state, title: `${state.title} (edited)` }, state)).toBe(true)
  })

  it('matches the saved body, so a change to the conversion shows in review', async () => {
    await expect(JSON.stringify(load(name).save(), null, 2) + '\n').toMatchFileSnapshot(
      `__snapshots__/save-body/${name}.json`,
    )
  })
})

describe('GET → PUT, part by part', () => {
  it('a programme: links as ids, people with their roles, shown-only links left out', () => {
    const { item, save } = load('programme-bachelor-of-design')
    const body = save()
    expect(body.links.disciplines).toEqual((item.links.disciplines as ItemRef[]).map((d) => d.id))
    expect(body.links.disciplines).toHaveLength(10)
    expect(body.links.campuses).toEqual([5])
    expect(body.links.people).toEqual([])
    expect(body.links).not.toHaveProperty('studentWorks')
  })

  it('a programme: a person added gets a role and no Hindi yet', () => {
    const { state, save } = load('programme-bachelor-of-design')
    const person: ItemRef = {
      id: 40,
      slug: 'asha',
      title: 'Asha',
      contentTypeKey: 'person',
      status: 'PUBLISHED',
      deleted: false,
    }
    const people: LinkValue = {
      kind: 'people',
      rows: [{ key: 'new', person, roleLabel: 'Programme coordinator', roleLabelHi: null }],
    }
    expect(save({ ...state, links: { ...state.links, people } }).links.people).toEqual([
      { personId: 40, roleLabel: 'Programme coordinator', roleLabelHi: null },
    ])
  })

  it('linked pages and people deleted since are not sent', () => {
    const { state, save } = load('programme-bachelor-of-design')
    const ref = (id: number, deleted: boolean): ItemRef => ({
      id,
      slug: `p${id}`,
      title: `P${id}`,
      contentTypeKey: 'person',
      status: 'PUBLISHED',
      deleted,
    })
    const links: Record<string, LinkValue> = {
      ...state.links,
      disciplines: { kind: 'items', items: [ref(1, false), ref(2, true)] },
      people: {
        kind: 'people',
        rows: [
          { key: 'a', person: ref(3, true), roleLabel: null, roleLabelHi: null },
          { key: 'b', person: ref(4, false), roleLabel: null, roleLabelHi: null },
        ],
      },
    }
    const body = save({ ...state, links })
    expect(body.links.disciplines).toEqual([1])
    expect(body.links.people).toEqual([{ personId: 4, roleLabel: null, roleLabelHi: null }])
  })

  it('a person: positions lose their id and keep title, Hindi and dates', () => {
    const { save } = load('person-yaatra-khan')
    const body = save()
    expect(body.links.positions).toEqual([
      { title: 'Faculty', titleHi: null, startDate: null, endDate: null },
    ])
    expect(body.links.disciplines).toEqual([939, 860])
    expect(body.links).not.toHaveProperty('programmes')
    expect(body.links).not.toHaveProperty('awards')
  })

  it('an event: a schedule’s campus becomes campusId, its dates stay as loaded', () => {
    const { save } = load('event-incubation-centre-inauguration')
    expect(save().links.schedules).toEqual([
      {
        campusId: 6,
        venue: 'NID Gandhinagar Campus',
        startDate: '2026-05-17T00:00:00.000Z',
        endDate: null,
      },
    ])
  })

  it('a static page: no fields, no links, a slider and both kinds of list section', () => {
    const { item, save } = load('static-knowledge-management-centre')
    const body = save()
    expect(body.fields).toBeNull()
    expect(body.links).toEqual({})
    expect(body.hero?.mediaIds).toHaveLength(item.hero?.media.length ?? 0)
    expect(body.sections.filter((s) => s.structured?.mode === 'DYNAMIC').length).toBeGreaterThan(0)
  })

  it('a page with no row of its own fields keeps fields: null until one is typed in', () => {
    const { form, state, save } = load('research_center-handloom')
    expect(state.fields).toBeNull()
    expect(save().fields).toBeNull()
    const typed = { ...emptyFields(form), about: 'Handloom research' }
    expect(save({ ...state, fields: typed }).fields).toEqual({
      about: 'Handloom research',
      aboutHi: null,
    })
  })

  it('reordering facts keeps each one’s Hindi with it', () => {
    const { state, save } = load('programme-bachelor-of-design')
    const facts = [...state.facts].reverse()
    const withHindi = facts.map((f, i) => (i === 0 ? { ...f, labelHi: 'अवधि' } : f))
    expect(save({ ...state, facts: withHindi }).facts.map((f) => [f.label, f.labelHi])).toEqual([
      ['Campus', 'अवधि'],
      ['Duration', null],
    ])
  })

  it('one edit changes only its own part of the body', () => {
    const { state, save } = load('static-knowledge-management-centre')
    const before = save()
    const after = save({ ...state, summary: 'A new summary' })
    const changed = PARTS.filter((p) => JSON.stringify(before[p]) !== JSON.stringify(after[p]))
    expect(changed).toEqual(['summary'])
  })

  it('SEO added to a page without any is indexed and followed, with nothing else set', () => {
    const { state, save } = load('event-incubation-centre-inauguration')
    expect(save({ ...state, seo: emptySeo() }).seo).toEqual({
      metaTitle: null,
      metaDescription: null,
      keywords: null,
      canonicalUrl: null,
      ogTitle: null,
      ogDescription: null,
      ogImageMediaId: null,
      isIndexed: true,
      isFollowed: true,
      metaTitleHi: null,
      metaDescriptionHi: null,
      keywordsHi: null,
      ogTitleHi: null,
      ogDescriptionHi: null,
    })
  })
})

describe('seoFromPage', () => {
  it('fills only the empty meta title and description, from the title and summary', () => {
    const seo = emptySeo()
    expect(seoFromPage(seo, { title: ' Doctorate ', summary: 'Four years.' })).toEqual({
      ...seo,
      metaTitle: 'Doctorate',
      metaDescription: 'Four years.',
    })
    const typed = { ...seo, metaTitle: 'PhD | NID' }
    expect(seoFromPage(typed, { title: 'Doctorate', summary: null })).toEqual(typed)
  })
})

describe('withMediaFocal: a position saved on the file', () => {
  const image = {
    id: 'img-9',
    url: 'http://media.invalid/kiln.jpg',
    mimeType: 'image/jpeg',
    altText: 'A kiln',
    title: null,
    caption: null,
    width: 1600,
    height: 900,
    focal: null,
  }

  it('changes every use of the file, the form and the loaded page alike', () => {
    const { state, save } = load('programme-bachelor-of-design')
    const initial: EditorState = { ...state, thumbnail: image, hero: [image] }
    const edited: EditorState = { ...initial, title: `${initial.title} (edited)` }
    const focal = { x: 0.2, y: 0.7 }

    const nextInitial = withMediaFocal(initial, 'img-9', focal)
    const nextState = withMediaFocal(edited, 'img-9', focal)
    expect(nextState.thumbnail?.focal).toEqual(focal)
    expect(nextState.hero[0].focal).toEqual(focal)
    // The unsaved title stays, and the position alone is no page change.
    expect(nextState.title).toBe(edited.title)
    expect(isChanged(nextState, nextInitial)).toBe(true)
    expect(isChanged(nextInitial, nextInitial)).toBe(false)
    expect(isChanged(withMediaFocal(initial, 'img-9', focal), nextInitial)).toBe(false)
    // The save sends ids, never positions.
    expect(save(nextState)).toEqual(save(edited))
  })

  it('leaves other files, and the parts without the file, as they were', () => {
    const { state } = load('programme-bachelor-of-design')
    const withOther: EditorState = { ...state, thumbnail: { ...image, id: 'img-1' } }
    expect(withMediaFocal(withOther, 'img-9', { x: 0, y: 0 })).toBe(withOther)
  })
})
