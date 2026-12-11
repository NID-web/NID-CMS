'use client'

import Box from '@mui/material/Box'
import Chip from '@mui/material/Chip'
import FormControlLabel from '@mui/material/FormControlLabel'
import Stack from '@mui/material/Stack'
import Switch from '@mui/material/Switch'
import Typography from '@mui/material/Typography'
import { Fragment, useState } from 'react'
import type { FormDefinition, Item, ItemRef, MediaRef } from '@/lib/content-form'
import { differs, isPartChanged, otherChanges, pageParts, type Part } from '@/lib/compare'
import { formatDateTime } from '@/lib/dates'
import { toRichDoc, type RichParagraph } from '@/lib/rich-text'
import { BLOCK_LABEL, SORT_LABEL, type ListSort } from '@/lib/sections'

export interface Side {
  label: string
  item: Item
}

/**
 * A page shown read-only, part by part, beside another version of it: a
 * version against the page now, or the live page against a proposed change
 * (cms-guide.md §9.3). The parts the backend lists in `changed` are
 * highlighted; with `right` left out, one version is shown on its own.
 */
export function PageComparison({
  form,
  left,
  right,
  changed,
}: {
  form: FormDefinition
  left: Side
  right?: Side
  changed: readonly string[]
}) {
  const parts = pageParts(form)
  const [onlyChanged, setOnlyChanged] = useState(changed.length > 0)
  const others = otherChanges(parts, changed)
  const shown = parts.filter((p) => !onlyChanged || isPartChanged(p, changed))
  const columns = right ? 2 : 1

  return (
    <Box>
      <Stack
        direction="row"
        spacing={2}
        sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 1, flexWrap: 'wrap' }}
        useFlexGap
      >
        <Typography variant="body2" color="text.secondary">
          {changed.length === 0
            ? 'No differences.'
            : `Differs in: ${parts
                .filter((p) => isPartChanged(p, changed))
                .map((p) => p.label)
                .concat(others)
                .join(', ')}.`}
        </Typography>
        {changed.length > 0 && (
          <FormControlLabel
            control={
              <Switch checked={onlyChanged} onChange={(e) => setOnlyChanged(e.target.checked)} />
            }
            label="Only what differs"
          />
        )}
      </Stack>
      <Box
        role="table"
        aria-label={right ? `${left.label} and ${right.label}` : left.label}
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', md: `repeat(${columns}, minmax(0, 1fr))` },
          columnGap: 0,
          border: 1,
          borderColor: 'divider',
          borderRadius: 1,
        }}
      >
        <Box role="row" sx={{ display: 'contents' }}>
          {[left, right]
            .filter((s): s is Side => !!s)
            .map((side) => (
              <Typography
                key={side.label}
                role="columnheader"
                variant="subtitle2"
                sx={{
                  px: 2,
                  py: 1,
                  bgcolor: 'grey.50',
                  borderBottom: 1,
                  borderColor: 'divider',
                  display: { xs: right ? 'none' : 'block', md: 'block' },
                }}
              >
                {side.label}
              </Typography>
            ))}
        </Box>
        {shown.map((part) => {
          const isChanged = isPartChanged(part, changed)
          return (
            <Box
              key={part.key}
              role="row"
              aria-label={isChanged ? `${part.label} (differs)` : part.label}
              data-changed={isChanged || undefined}
              sx={{
                gridColumn: '1 / -1',
                display: 'grid',
                gridTemplateColumns: 'subgrid',
                columnGap: 0,
                borderBottom: 1,
                borderColor: 'divider',
                '&:last-of-type': { borderBottom: 0 },
                ...(isChanged && {
                  backgroundColor: (t) => `${t.palette.warning.light}22`,
                  boxShadow: (t) => `inset 4px 0 0 ${t.palette.warning.main}`,
                }),
              }}
            >
              <Stack
                direction="row"
                spacing={1}
                sx={{ gridColumn: '1 / -1', alignItems: 'center', px: 2, pt: 1.5 }}
              >
                <Typography variant="overline" sx={{ lineHeight: 1.5 }}>
                  {part.label}
                </Typography>
                {isChanged && (
                  <Chip label="Differs" size="small" color="warning" variant="outlined" />
                )}
              </Stack>
              <Box role="cell" sx={{ px: 2, pb: 1.5, minWidth: 0 }}>
                {right && <SideLabel>{left.label}</SideLabel>}
                <PartValue part={part} item={left.item} other={right?.item} mark={isChanged} />
              </Box>
              {right && (
                <Box role="cell" sx={{ px: 2, pb: 1.5, minWidth: 0 }}>
                  <SideLabel>{right.label}</SideLabel>
                  <PartValue part={part} item={right.item} other={left.item} mark={isChanged} />
                </Box>
              )}
            </Box>
          )
        })}
        {others.length > 0 && (
          <Box sx={{ gridColumn: '1 / -1', px: 2, py: 1.5 }}>
            <Typography variant="body2">Also differs: {others.join(', ')}</Typography>
          </Box>
        )}
      </Box>
    </Box>
  )
}

/** On a narrow screen the columns stack, so each says which side it is. */
function SideLabel({ children }: { children: React.ReactNode }) {
  return (
    <Typography
      variant="caption"
      color="text.secondary"
      sx={{ display: { xs: 'block', md: 'none' } }}
    >
      {children}
    </Typography>
  )
}

const None = () => (
  <Typography variant="body2" color="text.secondary" component="span">
    None
  </Typography>
)

function Text({ value, hindi }: { value: string | null | undefined; hindi?: string | null }) {
  return (
    <Stack spacing={0.5}>
      {value ? <Typography variant="body2">{value}</Typography> : <None />}
      {hindi && (
        <Typography variant="body2" lang="hi">
          <Box component="span" sx={{ color: 'text.secondary' }}>
            Hindi:{' '}
          </Box>
          {hindi}
        </Typography>
      )}
    </Stack>
  )
}

/**
 * A TEXT block or long text as the website shows it: only <strong>, <em> and
 * lists (CLAUDE.md). Text the editor's format can't read is shown as HTML
 * source, never put into the page.
 */
function RichText({ html }: { html: string | null | undefined }) {
  if (!html) return <None />
  const doc = toRichDoc(html)
  if (!doc) {
    return (
      <Typography variant="body2" component="pre" sx={{ whiteSpace: 'pre-wrap', m: 0 }}>
        {html}
      </Typography>
    )
  }
  return (
    <Box sx={{ typography: 'body2', '& p': { m: 0, mb: 1 }, '& ul, & ol': { m: 0, mb: 1 } }}>
      {doc.content.map((block, i) =>
        block.type === 'paragraph' ? (
          <p key={i}>
            <Inline paragraph={block} />
          </p>
        ) : (
          <Box component={block.type === 'bulletList' ? 'ul' : 'ol'} key={i}>
            {block.content.map((li, j) => (
              <li key={j}>
                {li.content.map((p, k) => (
                  <Inline key={k} paragraph={p} />
                ))}
              </li>
            ))}
          </Box>
        ),
      )}
    </Box>
  )
}

function Inline({ paragraph }: { paragraph: RichParagraph }) {
  return (
    <>
      {(paragraph.content ?? []).map((node, i) => {
        let out: React.ReactNode = node.text
        if (node.marks?.some((m) => m.type === 'italic')) out = <em>{out}</em>
        if (node.marks?.some((m) => m.type === 'bold')) out = <strong>{out}</strong>
        return <Fragment key={i}>{out}</Fragment>
      })}
    </>
  )
}

function Media({ media }: { media: MediaRef | null | undefined }) {
  if (!media) return <None />
  const name = media.title || media.altText || media.id
  return (
    <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
      {media.mimeType.startsWith('image/') && media.url && (
        // A small preview of a library file; next/image would need every host configured.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={media.url}
          alt=""
          width={48}
          height={48}
          style={{ objectFit: 'cover', borderRadius: 4 }}
        />
      )}
      <Typography variant="body2">{name}</Typography>
    </Stack>
  )
}

const pageName = (ref: ItemRef | null | undefined) =>
  ref ? `${ref.title}${ref.deleted ? ' (deleted)' : ''}` : 'None'

/** A list whose entries are marked one by one when they differ from the other side's. */
function Entries<T>({
  rows,
  others,
  mark,
  render,
}: {
  rows: readonly T[]
  others: readonly T[] | undefined
  mark: boolean
  render: (row: T) => React.ReactNode
}) {
  if (!rows.length) return <None />
  return (
    <Stack component="ol" spacing={1} sx={{ m: 0, pl: 2.5 }}>
      {rows.map((row, i) => {
        const changed = mark && others !== undefined && differs(row, others[i])
        return (
          <Box
            component="li"
            key={i}
            data-changed={changed || undefined}
            sx={
              changed
                ? { outline: 2, outlineColor: 'warning.main', outlineOffset: 2, borderRadius: 0.5 }
                : undefined
            }
          >
            {render(row)}
          </Box>
        )
      })}
    </Stack>
  )
}

function PartValue({
  part,
  item,
  other,
  mark,
}: {
  part: Part
  item: Item
  other: Item | undefined
  mark: boolean
}) {
  switch (part.kind) {
    case 'text':
      return part.key === 'title' ? (
        <Text value={item.title} hindi={item.titleHi} />
      ) : (
        <Text value={item.summary} hindi={item.summaryHi} />
      )
    case 'date': {
      const value = part.key === 'publishedAt' ? item.publishedAt : item.expiryAt
      return value ? <Typography variant="body2">{formatDateTime(value)}</Typography> : <None />
    }
    case 'flag':
      return <Typography variant="body2">{item.isFeatured ? 'Yes' : 'No'}</Typography>
    case 'number':
      return item.orderIndex == null ? (
        <None />
      ) : (
        <Typography variant="body2">{item.orderIndex}</Typography>
      )
    case 'department':
      return <Text value={item.department?.name} />
    case 'media':
      return <Media media={item.thumbnail} />
    case 'field':
      return <FieldValue name={part.key.slice('fields.'.length)} item={item} />
    case 'link':
      return (
        <LinkValue
          value={item.links[part.key.slice('links.'.length)]}
          other={other?.links[part.key.slice('links.'.length)]}
          mark={mark}
        />
      )
    case 'hero':
      return (
        <Entries
          rows={item.hero?.media ?? []}
          others={other ? (other.hero?.media ?? []) : undefined}
          mark={mark}
          render={(m) => <Media media={m} />}
        />
      )
    case 'sections':
      return (
        <Entries
          rows={item.sections}
          others={other?.sections}
          mark={mark}
          render={(s) => <SectionValue section={s} />}
        />
      )
    case 'facts':
      return (
        <Entries
          rows={item.facts}
          others={other?.facts}
          mark={mark}
          render={(f) => (
            <Text value={`${f.label}: ${f.value}`} hindi={hindiPair(f.labelHi, f.valueHi)} />
          )}
        />
      )
    case 'contacts':
      return (
        <Entries
          rows={item.contacts}
          others={other?.contacts}
          mark={mark}
          render={(c) => (
            <Text
              value={`${c.label}: ${c.value}${c.personName ? ` (${c.personName})` : ''}`}
              hindi={hindiPair(c.labelHi, c.personNameHi)}
            />
          )}
        />
      )
    case 'tags':
      return item.tags.length ? (
        <Stack direction="row" spacing={0.5} useFlexGap sx={{ flexWrap: 'wrap' }}>
          {item.tags.map((t) => (
            <Chip key={t.id} label={t.name} size="small" />
          ))}
        </Stack>
      ) : (
        <None />
      )
    case 'seo':
      return <SeoValue item={item} />
  }
}

const hindiPair = (a: string | null | undefined, b: string | null | undefined) =>
  [a, b].filter(Boolean).join(': ') || null

function FieldValue({ name, item }: { name: string; item: Item }) {
  const value = item.fields?.[name]
  const hindi = item.fields?.[`${name}Hi`]
  const isHtml = (v: unknown) =>
    typeof v === 'string' && /<\/?(strong|em|ul|ol|li|p|br|a)\b/.test(v)
  if (isHtml(value) || isHtml(hindi)) {
    return (
      <Stack spacing={1}>
        <RichText html={value as string | null} />
        {typeof hindi === 'string' && hindi && (
          <Box lang="hi">
            <Typography variant="caption" color="text.secondary">
              Hindi
            </Typography>
            <RichText html={hindi} />
          </Box>
        )}
      </Stack>
    )
  }
  return (
    <Text
      value={value == null || value === '' ? null : String(value)}
      hindi={typeof hindi === 'string' ? hindi : null}
    />
  )
}

function LinkValue({ value, other, mark }: { value: unknown; other: unknown; mark: boolean }) {
  if (value == null) return <None />
  if (Array.isArray(value)) {
    return (
      <Entries
        rows={value as Record<string, unknown>[]}
        others={Array.isArray(other) ? (other as Record<string, unknown>[]) : undefined}
        mark={mark}
        render={(row) => <Typography variant="body2">{linkRow(row)}</Typography>}
      />
    )
  }
  const v = value as Record<string, unknown>
  if (typeof v.mimeType === 'string') return <Media media={v as unknown as MediaRef} />
  return <Typography variant="body2">{pageName(v as unknown as ItemRef)}</Typography>
}

/** One row of a link list: a page, a person with a role, a position, a schedule. */
function linkRow(row: Record<string, unknown>): string {
  if (typeof row.contentTypeKey === 'string') return pageName(row as unknown as ItemRef)
  if (row.person) {
    const role = row.roleLabel ? `, ${String(row.roleLabel)}` : ''
    return `${pageName(row.person as ItemRef)}${role}`
  }
  const dates = [row.startDate, row.endDate]
    .map((d) => (typeof d === 'string' && d ? formatDateTime(d) : null))
    .filter(Boolean)
    .join(' to ')
  if ('title' in row) return [String(row.title), dates].filter(Boolean).join(', ')
  const where = [pageName(row.campus as ItemRef | null), row.venue].filter((s) => s && s !== 'None')
  return [where.join(', '), dates].filter(Boolean).join(', ') || 'None'
}

function SectionValue({ section }: { section: Item['sections'][number] }) {
  const s = section.structured
  return (
    <Stack spacing={0.5}>
      <Typography variant="body2" sx={{ fontWeight: 600 }}>
        {section.title || 'Untitled section'}
        {!section.isEnabled && ' (switched off)'}
      </Typography>
      {section.titleHi && (
        <Typography variant="body2" lang="hi" color="text.secondary">
          Hindi: {section.titleHi}
        </Typography>
      )}
      {s ? (
        <Typography variant="body2">
          {s.mode === 'CURATED'
            ? `Hand-picked list (${s.contentType.displayName}): ${
                s.items.map(pageName).join(', ') || 'none'
              }`
            : `Latest ${s.contentType.displayName}${filterText(s.filter)}${
                s.sort ? `, ${SORT_LABEL[s.sort as ListSort] ?? s.sort}` : ''
              }${s.resultLimit ? `, at most ${s.resultLimit}` : ''}`}
        </Typography>
      ) : (
        section.blocks.map((b, i) => (
          <Box key={i} sx={{ pl: 1, borderLeft: 2, borderColor: 'divider' }}>
            <Typography variant="caption" color="text.secondary">
              {BLOCK_LABEL[b.blockType]}
            </Typography>
            {b.blockType === 'TEXT' ? (
              <>
                <RichText html={b.text} />
                {b.textHi && (
                  <Box lang="hi">
                    <Typography variant="caption" color="text.secondary">
                      Hindi
                    </Typography>
                    <RichText html={b.textHi} />
                  </Box>
                )}
              </>
            ) : b.blockType === 'LINK' ? (
              <Text
                value={`${b.text ?? ''} → ${
                  b.item
                    ? pageName(b.item)
                    : b.media
                      ? (b.media.title ?? b.media.id)
                      : (b.url ?? '')
                }`}
                hindi={b.textHi}
              />
            ) : b.blockType === 'CONTENT_REFERENCE' ? (
              <Typography variant="body2">{pageName(b.item)}</Typography>
            ) : (
              <Media media={b.media} />
            )}
          </Box>
        ))
      )}
    </Stack>
  )
}

function filterText(filter: Record<string, unknown> | null | undefined): string {
  if (!filter) return ''
  const parts: string[] = []
  if (filter.isFeatured) parts.push('featured')
  if (typeof filter.taxonomyTermSlug === 'string') parts.push(`tagged ${filter.taxonomyTermSlug}`)
  return parts.length ? ` (${parts.join(', ')})` : ''
}

function SeoValue({ item }: { item: Item }) {
  const seo = item.seo
  if (!seo) return <None />
  const rows: [string, string | null | undefined, string | null | undefined][] = [
    ['Title', seo.metaTitle, seo.metaTitleHi],
    ['Description', seo.metaDescription, seo.metaDescriptionHi],
    ['Keywords', seo.keywords, seo.keywordsHi],
    ['Canonical URL', seo.canonicalUrl, null],
    ['Share title', seo.ogTitle, seo.ogTitleHi],
    ['Share description', seo.ogDescription, seo.ogDescriptionHi],
    ['Share image', seo.ogImage ? (seo.ogImage.title ?? seo.ogImage.id) : null, null],
  ]
  return (
    <Stack spacing={0.5}>
      {rows
        .filter(([, en, hi]) => en || hi)
        .map(([label, en, hi]) => (
          <Typography variant="body2" key={label}>
            <Box component="span" sx={{ color: 'text.secondary' }}>
              {label}:{' '}
            </Box>
            {en || '—'}
            {hi && (
              <Box component="span" lang="hi">
                {' '}
                / {hi}
              </Box>
            )}
          </Typography>
        ))}
      <Typography variant="body2" color="text.secondary">
        {seo.isIndexed ? 'Search engines may list it' : 'Hidden from search engines'}
        {seo.isFollowed ? '' : ', links not followed'}
      </Typography>
    </Stack>
  )
}
