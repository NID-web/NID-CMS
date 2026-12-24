import { describe, expect, it } from 'vitest'
import { fixture, FIXTURES } from '@/test/fixtures/content'
import { toEditorState, toSaveBody, type ItemRef, type MediaRef } from './content-form'
import { droppedTagsMessage } from './rich-text'
import { checkEditorState } from './save-errors'
import {
  arrowMessage,
  checkSections,
  heroBody,
  newBlock,
  newSection,
  sectionBody,
  sectionWarnings,
  standfirstKey,
  toHeroState,
  toSectionState,
  UNTITLED_MESSAGE,
  withFilter,
  withLinkTarget,
  type BlockState,
  type SectionState,
} from './sections'

// cms-guide.md §3.5, §3.6 and §7.4, and the old CMS's editor rules
// (docs/archive/payload-knowledge.md §2–3), on real pages.

const sectionsOf = (name: (typeof FIXTURES)[number]) =>
  fixture(name).item.sections.map(toSectionState)

const PAGE: ItemRef = {
  id: 821,
  slug: 'news-events',
  title: 'News & Events',
  contentTypeKey: 'static',
  status: 'PUBLISHED',
  deleted: false,
}
const PDF: MediaRef = {
  id: 'doc-1',
  url: 'http://media.invalid/tender.pdf',
  mimeType: 'application/pdf',
  altText: null,
  title: 'Tender notice',
  caption: null,
  width: null,
  height: null,
  focal: null,
}
const IMAGE: MediaRef = { ...PDF, id: 'img-1', mimeType: 'image/jpeg', title: null }

const block = (type: BlockState['blockType'], patch: Partial<BlockState> = {}): BlockState => ({
  ...newBlock(type),
  ...patch,
})
const specific = (title: string | null, blocks: BlockState[]): SectionState => ({
  ...newSection('SPECIFIC'),
  title,
  blocks,
})

describe('blocks: GET → form → PUT', () => {
  it.each(FIXTURES)('%s: every block comes back as loaded, ids and order dropped', (name) => {
    const { item } = fixture(name)
    item.sections.forEach((loaded) => {
      const body = sectionBody(toSectionState(loaded))
      if (loaded.sectionType === 'SPECIFIC') {
        expect(body.blocks).toEqual(
          loaded.blocks.map((b) => ({
            blockType: b.blockType,
            text: b.text ?? null,
            ...((b.blockType === 'TEXT' || b.blockType === 'LINK') && {
              textHi: b.textHi ?? null,
            }),
            mediaId: b.media?.id ?? null,
            itemId: b.item?.id ?? null,
            url: b.url ?? null,
          })),
        )
        expect(body).not.toHaveProperty('structured')
      }
    })
  })

  it('a LINK block shows the target it was loaded with', () => {
    const kmc = sectionsOf('static-knowledge-management-centre')
    const links = kmc.flatMap((s) => s.blocks).filter((b) => b.blockType === 'LINK')
    expect(links.find((b) => b.text === 'KMC Database')?.linkTarget).toBe('url')
    expect(links.find((b) => b.text === 'FAQ')?.linkTarget).toBe('document')
  })

  it('pointing a LINK elsewhere clears the old target, so exactly one is sent', () => {
    const link = block('LINK', { text: 'Tender', url: 'https://nid.edu/tender' })
    const toPage = { ...withLinkTarget(link, 'page'), item: PAGE }
    expect(sectionBody(specific('Notices', [toPage])).blocks?.[0]).toEqual({
      blockType: 'LINK',
      text: 'Tender',
      textHi: null,
      mediaId: null,
      itemId: 821,
      url: null,
    })
    const toFile = { ...withLinkTarget(toPage, 'document'), media: PDF }
    expect(sectionBody(specific('Notices', [toFile])).blocks?.[0]).toMatchObject({
      mediaId: 'doc-1',
      itemId: null,
      url: null,
    })
    // Choosing the target it already has changes nothing.
    expect(withLinkTarget(toFile, 'document')).toBe(toFile)
  })

  it('new blocks of each type send their target and Hindi only where §11.4 has it', () => {
    const body = sectionBody(
      specific('Gallery', [
        block('TEXT', { text: 'Intro' }),
        block('IMAGE', { media: IMAGE }),
        block('VIDEO', { media: { ...IMAGE, id: 'vid-1', mimeType: 'video/mp4' } }),
        block('CONTENT_REFERENCE', { item: PAGE }),
      ]),
    )
    expect(body.blocks).toEqual([
      { blockType: 'TEXT', text: 'Intro', textHi: null, mediaId: null, itemId: null, url: null },
      { blockType: 'IMAGE', text: null, mediaId: 'img-1', itemId: null, url: null },
      { blockType: 'VIDEO', text: null, mediaId: 'vid-1', itemId: null, url: null },
      { blockType: 'CONTENT_REFERENCE', text: null, mediaId: null, itemId: 821, url: null },
    ])
    expect(body).toMatchObject({ sectionType: 'SPECIFIC', title: 'Gallery', isEnabled: true })
  })
})

describe('list sections: GET → form → PUT', () => {
  it('CURATED sends its items in order; DYNAMIC its filter, sort and limit', () => {
    const [featured, , events] = sectionsOf('static-news-events')
    expect(sectionBody(featured).structured).toEqual({
      contentTypeKey: 'news',
      mode: 'DYNAMIC',
      filter: { isFeatured: true },
      sort: 'publishedAt:desc',
      resultLimit: 6,
    })
    expect(sectionBody(events).structured).toMatchObject({
      contentTypeKey: 'event',
      mode: 'CURATED',
      resultLimit: null,
    })
    expect(sectionBody(events)).not.toHaveProperty('blocks')
  })

  it('a picked page deleted since is not sent: the backend would refuse the whole save', () => {
    const picked = (id: number, deleted: boolean): ItemRef => ({ ...PAGE, id, deleted })
    const section: SectionState = {
      ...newSection('STRUCTURED'),
      title: 'Senate Members',
      structured: {
        contentType: { key: 'person', displayName: 'Person' },
        mode: 'CURATED',
        items: [picked(7, false), picked(8, true), picked(9, false)],
        filter: null,
        sort: null,
        resultLimit: null,
      },
    }
    expect(sectionBody(section).structured).toMatchObject({ itemIds: [7, 9] })
  })

  it('switching mode keeps the other mode’s choices in the form, but sends only its own', () => {
    const [, , events] = sectionsOf('static-news-events')
    const st = events.structured!
    const dynamic = { ...events, structured: { ...st, mode: 'DYNAMIC' as const } }
    expect(sectionBody(dynamic).structured).not.toHaveProperty('itemIds')
    const back = { ...dynamic, structured: { ...dynamic.structured, mode: 'CURATED' as const } }
    expect(sectionBody(back)).toEqual(sectionBody(events))
  })

  it('a filter is null when nothing is left in it', () => {
    const on = withFilter(null, 'isFeatured', true)
    expect(on).toEqual({ isFeatured: true })
    const both = withFilter(on, 'taxonomyTermSlug', 'pride-of-nid')
    expect(both).toEqual({ isFeatured: true, taxonomyTermSlug: 'pride-of-nid' })
    expect(
      withFilter(withFilter(both, 'isFeatured', undefined), 'taxonomyTermSlug', undefined),
    ).toBe(null)
  })
})

describe('hero (§3.6, §7.4)', () => {
  it('sends only the files, in order; none is null', () => {
    const { item } = fixture('static-knowledge-management-centre')
    const hero = toHeroState(item.hero)
    expect(item.hero?.mode).toBe('CAROUSEL')
    expect(heroBody(hero)).toEqual({ mediaIds: item.hero?.media.map((m) => m.id) })
    expect(heroBody([...hero].reverse())?.mediaIds).toEqual(
      item.hero?.media.map((m) => m.id).reverse(),
    )
    expect(heroBody([])).toBeNull()
    expect(toHeroState(null)).toEqual([])
  })

  it('never sends mode or a rotation interval', () => {
    for (const name of FIXTURES) {
      const { item, form } = fixture(name)
      const body = toSaveBody(toEditorState(item, form), form, item)
      if (body.hero) expect(Object.keys(body.hero)).toEqual(['mediaIds'])
    }
  })
})

describe('the CMS’s own checks', () => {
  it('real pages as loaded pass every check and warn about nothing', () => {
    for (const name of FIXTURES) {
      const { item } = fixture(name)
      const sections = item.sections.map(toSectionState)
      expect(checkSections(sections, sections), name).toEqual([])
      expect(sectionWarnings(sections, sections, item.slug), name).toEqual([])
    }
  })

  it('every section needs a title: asked before saving, unless the page loaded with untitled ones', () => {
    const loaded = sectionsOf('programme-doctorate')
    const untitled = [...loaded, specific('  ', [block('TEXT', { text: 'More' })])]
    expect(sectionWarnings(untitled, loaded, 'doctorate')).toEqual([
      { path: 'sections[2].title', message: UNTITLED_MESSAGE, confirm: true },
    ])
    // A legacy page that already had one: still shown, not asked.
    expect(sectionWarnings(untitled, untitled, 'doctorate')).toEqual([
      { path: 'sections[2].title', message: UNTITLED_MESSAGE, confirm: false },
    ])
  })

  it('no arrows in a LINK label: an error when typed, a warning when loaded that way', () => {
    for (const arrow of ['→', '←', '»', '›', '⟶']) {
      const s = [
        specific('Apply', [block('LINK', { text: `Apply ${arrow}`, url: 'https://a.in' })]),
      ]
      expect(checkSections(s, [])).toEqual([
        `sections[0].blocks[0].text ${arrowMessage(`Apply ${arrow}`)}`,
      ])
    }
    const legacy = [specific('Apply', [block('LINK', { text: 'Apply »', url: 'https://a.in' })])]
    expect(checkSections(legacy, legacy)).toEqual([])
    expect(sectionWarnings(legacy, legacy, 'x')).toEqual([
      { path: 'sections[0].blocks[0].text', message: arrowMessage('Apply »'), confirm: false },
    ])
    // The Hindi label too; a TEXT block may have arrows.
    const hindi = [
      specific('A', [block('LINK', { text: 'Apply', textHi: 'आवेदन →', url: 'https://a.in' })]),
    ]
    expect(checkSections(hindi, [])).toEqual([
      `sections[0].blocks[0].textHi ${arrowMessage('आवेदन →')}`,
    ])
    expect(checkSections([specific('A', [block('TEXT', { text: 'Next → step' })])], [])).toEqual([])
  })

  it('a TEXT block can’t gain a tag the website drops; one loaded with it keeps it', () => {
    const typed = [
      specific('A', [
        block('TEXT', { text: 'See <a href="https://nid.edu">NID</a>', textHi: '<h2>शीर्षक</h2>' }),
      ]),
    ]
    expect(checkSections(typed, [])).toEqual([
      `sections[0].blocks[0].text ${droppedTagsMessage(['a'])}`,
      `sections[0].blocks[0].textHi ${droppedTagsMessage(['h2'])}`,
    ])
    // Loaded with a <p> and a <br>: an edit keeps them, but can't add an <a>.
    const legacy = [specific('A', [block('TEXT', { text: '<p>One<br>two</p>' })])]
    expect(checkSections(legacy, legacy)).toEqual([])
    const edited = [
      { ...legacy[0], blocks: [{ ...legacy[0].blocks[0], text: '<p>One<br><a>two</a></p>' }] },
    ]
    expect(checkSections(edited, legacy)).toEqual([
      `sections[0].blocks[0].text ${droppedTagsMessage(['a'])}`,
    ])
    // What the site shows is fine.
    const site = '<strong>a</strong> <em>b</em>\n\n<ol><li>c</li></ol>'
    expect(checkSections([specific('A', [block('TEXT', { text: site })])], [])).toEqual([])
  })

  it('campuses About keeps exactly 5 blocks: a change in count is asked about', () => {
    const five = Array.from({ length: 5 }, () => block('TEXT', { text: 'x' }))
    const loaded = [specific('About', five)]
    expect(sectionWarnings(loaded, loaded, 'campuses')).toEqual([])
    const six = [specific('About', [...five, block('TEXT', { text: 'y' })])]
    expect(sectionWarnings(six, loaded, 'campuses')).toEqual([
      {
        path: 'sections[0].blocks',
        message:
          'The website reads this section’s 5 blocks by position. With 6, it shows its built-in copy instead, without a word.',
        confirm: true,
      },
    ])
    // Another page with an About section of 6 is fine.
    expect(sectionWarnings(six, loaded, 'bachelor-of-design')).toEqual([])
  })

  it('directors-message Message keeps exactly 8: removing or renaming the section is asked about too', () => {
    const eight = Array.from({ length: 8 }, () => block('TEXT', { text: 'x' }))
    const loaded = [specific('Message', eight)]
    const renamed = [specific('A message', eight)]
    expect(sectionWarnings(renamed, loaded, 'directors-message')).toEqual([
      expect.objectContaining({ path: 'sections', confirm: true }),
    ])
    // Already wrong when loaded: shown, but the save doesn't ask until the count moves.
    const seven = [specific('Message', eight.slice(1))]
    expect(sectionWarnings(seven, seven, 'directors-message')).toEqual([
      expect.objectContaining({ path: 'sections[0].blocks', confirm: false }),
    ])
  })

  it('the standfirst is the first TEXT block of the first switched-on section', () => {
    const [about] = sectionsOf('programme-bachelor-of-design')
    expect(standfirstKey([about])).toBe(about.blocks[0].key)
    const imageFirst = specific('Intro', [block('IMAGE'), block('TEXT', { text: 'Lead' })])
    expect(standfirstKey([imageFirst, about])).toBe(imageFirst.blocks[1].key)
    expect(standfirstKey([{ ...imageFirst, isEnabled: false }, about])).toBe(about.blocks[0].key)
    expect(standfirstKey([newSection('STRUCTURED'), about])).toBeNull()
    expect(standfirstKey([])).toBeNull()
    // A person's page shows its sections whole: no standfirst.
    expect(standfirstKey([about], 'person')).toBeNull()
    expect(standfirstKey([about], 'static')).toBe(about.blocks[0].key)
  })

  it('structure the backend refuses is caught before sending', () => {
    const list = newSection('STRUCTURED')
    const messages = checkSections(
      [
        specific('Empty', []),
        specific('Blocks', [
          block('TEXT', { text: '  ' }),
          block('IMAGE'),
          block('VIDEO'),
          block('CONTENT_REFERENCE'),
          block('LINK', { text: 'Go' }),
          withLinkTarget(block('LINK', { text: 'Doc' }), 'document'),
          block('LINK', { text: 'Ftp', url: 'ftp://x' }),
          block('LINK', { text: 'Mail', url: 'mailto:kmc@nid.edu' }),
        ]),
        list,
        {
          ...list,
          structured: {
            ...list.structured!,
            contentType: { key: 'news', displayName: 'News' },
            mode: 'CURATED',
          },
        },
        {
          ...list,
          structured: {
            ...list.structured!,
            contentType: { key: 'news', displayName: 'News' },
            resultLimit: 201,
          },
        },
      ],
      [],
    )
    expect(messages).toEqual([
      'sections[0].blocks: add at least one block',
      'sections[1].blocks[0].text is required',
      'sections[1].blocks[1].mediaId: choose an image',
      'sections[1].blocks[2].mediaId: choose a video',
      'sections[1].blocks[3].itemId: choose a page',
      'sections[1].blocks[4].url: enter an address',
      'sections[1].blocks[5].mediaId: choose a document',
      'sections[1].blocks[6].url must start with https://, http:// or mailto:',
      'sections[2].structured.contentTypeKey: choose a content type',
      'sections[3].structured.itemIds: pick at least one page',
      'sections[4].structured.resultLimit must be between 1 and 200',
    ])
  })

  it('the editor puts each message under its own field', () => {
    const { item, form } = fixture('programme-bachelor-of-design')
    const state = toEditorState(item, form)
    const loaded = state.sections
    const sections = [...loaded, specific(null, [block('LINK', { text: 'Apply →' })])]
    const errors = checkEditorState({ ...state, sections }, form, state)
    expect(Object.keys(errors.byPath)).toEqual([
      'sections[3].blocks[0].text',
      'sections[3].blocks[0].url',
    ])
    expect(errors.general).toEqual([])
  })
})
