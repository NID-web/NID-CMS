/* eslint-disable @typescript-eslint/no-explicit-any */
// Applies content patches (content/README.md) as DRAFTS. Every change is
// checked against the CMS before anything is written; one failure writes
// nothing. Run: npm run content:apply -- <dir> [--dry-run] [--with-quotes]
//   [--with-membership] [--report <file.md>]
import fs from 'node:fs/promises'
import path from 'node:path'
import { getPayload } from 'payload'
import config from '../src/payload.config'
import { DETAIL_SPEC, detailGroupName } from '../src/content/detail'
import { inlineHTMLToLexical, lexicalToInlineHTML } from '../src/content/richtext'
import { ARROW_CHARS } from '../src/content/validation'

type Doc = Record<string, any>
type Change = Doc & { op: string; slug: string; note?: string; _file: string }

const args = process.argv.slice(2)
const dir = args.find((a) => !a.startsWith('--') && args[args.indexOf(a) - 1] !== '--report')
const flag = (f: string) => args.includes(f)
const reportPath = args.includes('--report') ? args[args.indexOf('--report') + 1] : null
if (!dir) {
  console.error('usage: npm run content:apply -- <dir> [--dry-run] [--with-quotes] [--with-membership] [--report file.md]')
  process.exit(2)
}

// Pages that slice a section by block position and fall back to built-in copy
// when the count differs (x-website getPage.ts PAGE_CONFIG `of:`).
const GUARDS: Record<string, Record<string, number>> = {
  campuses: { About: 5 },
  'directors-message': { Message: 8 },
}
const OPS = new Set(['replaceSectionText', 'replaceTextBlock', 'setHeroText', 'setLinkUrl', 'setContacts', 'setDetail', 'setPerson'])

// ── Read the patches ─────────────────────────────────────────────────────────
const files = (await fs.readdir(dir)).filter((f) => f.endsWith('.json')).sort()
const changes: Change[] = []
const errors: string[] = []
for (const f of files) {
  const body = JSON.parse(await fs.readFile(path.join(dir, f), 'utf8'))
  for (const c of body.changes ?? []) changes.push({ ...c, _file: f })
}

const payload = await getPayload({ config })
const words = (s: string | null | undefined) => (s ?? '').replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length
const where = (c: Change) => `${c._file}: ${c.op} ${c.slug}${c.section ? ` "${c.section}"` : ''}`

function checkInline(text: unknown, at: string) {
  if (typeof text !== 'string' || !text.trim()) return errors.push(`${at}: empty paragraph`)
  const tags = [...text.matchAll(/<\/?([a-z][a-z0-9]*)\b[^>]*>/gi)].map((m) => m[1].toLowerCase())
  const bad = tags.filter((t) => t !== 'strong' && t !== 'em')
  if (bad.length) errors.push(`${at}: tags the site does not render: <${[...new Set(bad)].join('>, <')}>`)
}

// ── Build each page's draft from its published version ──────────────────────
const bySlug = new Map<string, Change[]>()
for (const c of changes) {
  if (!OPS.has(c.op)) errors.push(`${where(c)}: unknown op`)
  else bySlug.set(c.slug, [...(bySlug.get(c.slug) ?? []), c])
}

// For "is this already the latest version": keys sorted, row ids and empty
// values dropped. Payload stores Lexical JSON with its keys reordered and adds
// `blockName: null`, so a plain JSON compare never matches.
const canonical = (v: any): any =>
  Array.isArray(v)
    ? v.map(canonical)
    : v && typeof v === 'object'
      ? Object.fromEntries(
          Object.keys(v)
            .filter((k) => k !== 'id' && v[k] !== null && v[k] !== undefined)
            .sort()
            .map((k) => [k, canonical(v[k])]),
        )
      : v

const textBlock = (html: string, keep?: Doc) => ({
  ...(keep ? { id: keep.id, legacyId: keep.legacyId } : {}),
  blockType: 'text',
  body: inlineHTMLToLexical(html).state,
})

interface Plan {
  slug: string
  id: number
  data: Doc
  lines: string[]
  notes: string[]
  unchanged: boolean
}
const plans: Plan[] = []

for (const [slug, list] of bySlug) {
  const found = await payload.find({ collection: 'content', where: { slug: { equals: slug } }, limit: 1, depth: 0, draft: false, overrideAccess: true })
  const doc = found.docs[0] as Doc | undefined
  if (!doc || doc._status !== 'published') {
    errors.push(`${list[0]._file}: ${slug}: no published record with this slug`)
    continue
  }
  const sections: Doc[] = structuredClone(doc.sections ?? [])
  const data: Doc = {}
  const lines: string[] = []
  const notes: string[] = []
  const section = (c: Change, title: string, create = false) => {
    let s = sections.find((x) => x.title === title)
    if (!s && create) {
      s = { title, type: 'SPECIFIC', blocks: [] }
      sections.push(s)
    }
    if (!s) errors.push(`${where(c)}: no section titled "${title}" (titles: ${sections.map((x) => `"${x.title}"`).join(', ')})`)
    else if (s.type !== 'SPECIFIC') errors.push(`${where(c)}: "${title}" is a list of records, not text`)
    return s?.type === 'SPECIFIC' ? s : null
  }
  const replaceText = (s: Doc, paragraphs: string[]) => {
    const old = (s.blocks ?? []) as Doc[]
    const oldText = old.filter((b) => b.blockType === 'text')
    const before = oldText.reduce((n, b) => n + words(lexicalToInlineHTML(b.body)), 0)
    s.blocks = [...paragraphs.map((p, i) => textBlock(p, oldText[i])), ...old.filter((b) => b.blockType !== 'text')]
    return `${oldText.length} blocks, ${before}w → ${paragraphs.length} blocks, ${paragraphs.reduce((n, p) => n + words(p), 0)}w`
  }

  for (const c of list) {
    if (c.note) notes.push(`${c.op}${c.section ? ` "${c.section}"` : ''}: ${c.note}`)
    switch (c.op) {
      case 'replaceSectionText': {
        const s = section(c, c.section)
        if (!Array.isArray(c.paragraphs) || !c.paragraphs.length) errors.push(`${where(c)}: no paragraphs`)
        c.paragraphs?.forEach((p: string, i: number) => checkInline(p, `${where(c)} [${i + 1}]`))
        const guard = GUARDS[slug]?.[c.section]
        if (guard && c.paragraphs?.length !== guard) {
          errors.push(`${where(c)}: the site needs exactly ${guard} blocks here, the patch has ${c.paragraphs?.length}`)
        }
        if (s && Array.isArray(c.paragraphs)) lines.push(`"${c.section}": ${replaceText(s, c.paragraphs)}`)
        break
      }
      case 'replaceTextBlock': {
        const s = section(c, c.section)
        checkInline(c.text, where(c))
        const texts = (s?.blocks ?? []).filter((b: Doc) => b.blockType === 'text')
        const target = texts[c.index - 1]
        if (s && !target) errors.push(`${where(c)}: has ${texts.length} text blocks, no block ${c.index}`)
        if (target) {
          lines.push(`"${c.section}" block ${c.index}: ${words(lexicalToInlineHTML(target.body))}w → ${words(c.text)}w`)
          target.body = inlineHTMLToLexical(c.text).state
        }
        break
      }
      case 'setHeroText':
        if (typeof c.value !== 'string' || !c.value.trim()) errors.push(`${where(c)}: empty value`)
        lines.push(`heroText: ${words(doc.heroText)}w → ${words(c.value)}w`)
        data.heroText = c.value
        break
      case 'setLinkUrl': {
        const s = section(c, c.section)
        const link = (s?.blocks ?? []).find((b: Doc) => b.blockType === 'link' && b.label === c.label)
        if (s && !link) errors.push(`${where(c)}: no LINK block labelled "${c.label}"`)
        if (c.newLabel && ARROW_CHARS.test(c.newLabel)) errors.push(`${where(c)}: arrow in label "${c.newLabel}"`)
        if (!/^https?:\/\//.test(c.url ?? '')) errors.push(`${where(c)}: url must be absolute`)
        if (link) {
          lines.push(`link "${c.label}": ${link.url} → ${c.url}${c.newLabel ? `, label → "${c.newLabel}"` : ''}`)
          link.url = c.url
          if (c.newLabel) link.label = c.newLabel
        }
        break
      }
      case 'setContacts': {
        const ok = Array.isArray(c.contacts) && c.contacts.every((x: Doc) => x.label && x.value && (x.type === 'EMAIL' || x.type === 'PHONE'))
        if (!ok) errors.push(`${where(c)}: each contact needs label, value and type EMAIL or PHONE`)
        lines.push(`contacts: ${(doc.contacts ?? []).length} → ${(c.contacts ?? []).length}`)
        data.contacts = (c.contacts ?? []).map((x: Doc) => ({ label: x.label, type: x.type, value: x.value, personName: x.personName ?? null }))
        break
      }
      case 'setDetail': {
        const spec = DETAIL_SPEC[doc.contentType as keyof typeof DETAIL_SPEC] ?? []
        const group = detailGroupName(doc.contentType)
        data[group] = { ...(data[group] ?? doc[group] ?? {}) }
        for (const [k, v] of Object.entries(c.fields ?? {})) {
          const f = spec.find((x) => x.name === k)
          if (!f || !['text', 'textarea', 'number'].includes(f.kind)) errors.push(`${where(c)}: "${k}" is not a text or number field of ${doc.contentType}`)
          else {
            lines.push(`detail.${k}: ${JSON.stringify(doc[group]?.[k] ?? null)?.slice(0, 40)} → ${JSON.stringify(v)?.slice(0, 40)}`)
            data[group][k] = v
          }
        }
        break
      }
      case 'setPerson': {
        if (doc.contentType !== 'person') {
          errors.push(`${where(c)}: ${slug} is a ${doc.contentType}, not a person`)
          break
        }
        const bio: string[] = Array.isArray(c.bio) ? c.bio : []
        if (!bio.length) errors.push(`${where(c)}: no bio`)
        bio.forEach((p, i) => /<[a-z]/i.test(p) && errors.push(`${where(c)}: bio paragraph ${i + 1} has HTML; bios are plain text`))
        const paras = flag('--with-quotes') && c.quote ? [`“${c.quote}”`, ...bio] : bio
        const group = detailGroupName('person')
        const oldBio = doc[group]?.bio ?? ''
        data[group] = { ...(data[group] ?? doc[group] ?? {}), bio: paras.join('\n\n') }
        lines.push(`bio: ${words(oldBio)}w → ${words(paras.join(' '))}w${c.quote ? (flag('--with-quotes') ? ' (with quote)' : ' (quote held)') : ''}`)
        // Membership lines are held back (the page shows membership already),
        // except one the person's Responsibilities show today: holding that
        // back would delete live text the document never asked to remove.
        const norm = (s: string) => s.replace(/\s+/g, ' ').trim().toLowerCase()
        const live = new Set(
          ((sections.find((x) => x.title === 'Responsibilities')?.blocks ?? []) as Doc[])
            .filter((b) => b.blockType === 'text')
            .map((b) => norm(lexicalToInlineHTML(b.body) ?? '')),
        )
        const membership: string[] = c.membership ?? []
        const keptLive = membership.filter((m) => live.has(norm(m)))
        if (keptLive.length && !flag('--with-membership')) lines.push(`membership kept (already shown): ${keptLive.join('; ')}`)
        const posts: string[] = [...(c.responsibilities ?? []), ...(flag('--with-membership') ? membership : keptLive)]
        posts.forEach((p, i) => checkInline(p, `${where(c)} responsibility ${i + 1}`))
        if (posts.length) {
          const s = section(c, 'Responsibilities', true)
          if (s) lines.push(`"Responsibilities": ${replaceText(s, posts)}`)
        }
        if (c.expertise?.length) lines.push(`expertise: ${c.expertise.length} items held (no field yet)`)
        break
      }
    }
  }
  if (lines.some((l) => l.startsWith('"'))) data.sections = sections

  // Unchanged when the latest version (draft or published) already says this.
  const latest = (await payload.findByID({ collection: 'content', id: doc.id, depth: 0, draft: true, overrideAccess: true })) as Doc
  const same = Object.keys(data).every((k) => JSON.stringify(canonical(latest[k])) === JSON.stringify(canonical(data[k])))
  plans.push({ slug, id: doc.id, data, lines, notes, unchanged: same })
}

// ── Report, then write ───────────────────────────────────────────────────────
const report: string[] = [`# Content patch review: ${dir}`, '', `${changes.length} changes in ${files.length} files, ${plans.length} pages.`, '']
for (const p of plans) {
  report.push(`## ${p.slug}${p.unchanged ? ' (already up to date)' : ''}`, `Admin: /admin/collections/content/${p.id}`, ...p.lines.map((l) => `- ${l}`))
  if (p.notes.length) report.push('', '**Notes for the reviewer:**', ...p.notes.map((n) => `- ${n}`))
  report.push('')
}
if (errors.length) {
  console.error(`[content] ${errors.length} problems, nothing written:\n  ${errors.join('\n  ')}`)
  process.exit(1)
}
if (reportPath) await fs.writeFile(reportPath, report.join('\n'))
else console.info(report.join('\n'))

if (flag('--dry-run')) {
  console.info(`[content] dry run: ${plans.filter((p) => !p.unchanged).length} drafts would be saved`)
  process.exit(0)
}
let saved = 0
for (const p of plans) {
  if (p.unchanged) continue
  await payload.update({ collection: 'content', id: p.id, data: p.data, draft: true, overrideAccess: true, depth: 0 })
  saved++
}
console.info(`[content] ${saved} drafts saved, ${plans.length - saved} already up to date. Publish each in the admin after review.`)
process.exit(0)
