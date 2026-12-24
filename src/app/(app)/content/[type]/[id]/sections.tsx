'use client'

import AddOutlined from '@mui/icons-material/AddOutlined'
import ExpandLessOutlined from '@mui/icons-material/ExpandLessOutlined'
import ExpandMoreOutlined from '@mui/icons-material/ExpandMoreOutlined'
import Autocomplete from '@mui/material/Autocomplete'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Checkbox from '@mui/material/Checkbox'
import Chip from '@mui/material/Chip'
import Collapse from '@mui/material/Collapse'
import FormControlLabel from '@mui/material/FormControlLabel'
import FormHelperText from '@mui/material/FormHelperText'
import IconButton from '@mui/material/IconButton'
import MenuItem from '@mui/material/MenuItem'
import Paper from '@mui/material/Paper'
import Stack from '@mui/material/Stack'
import Switch from '@mui/material/Switch'
import TextField from '@mui/material/TextField'
import ToggleButton from '@mui/material/ToggleButton'
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup'
import Typography from '@mui/material/Typography'
import { useState } from 'react'
import { AnyPagePicker } from '@/components/content/AnyPagePicker'
import { HindiRichText, HindiText } from '@/components/editor/hindi'
import {
  DragHandle,
  IntegerInput,
  moved,
  OptionalText,
  RowActions,
} from '@/components/editor/inputs'
import { MediaField } from '@/components/editor/MediaField'
import { RichTextEditor } from '@/components/editor/RichTextEditor'
import { useDragSort } from '@/components/editor/useDragSort'
import { Notice, Panel } from '@/components/ui'
import { linkWarning } from '@/lib/content-links'
import { slotFor } from '@/lib/image-frames'
import type { ItemRef } from '@/lib/content-form'
import {
  BLOCK_LABEL,
  MAX_BLOCKS,
  MAX_CURATED,
  MAX_SECTIONS,
  newBlock,
  newSection,
  SORT_LABEL,
  standfirstKey,
  withFilter,
  withLinkTarget,
  type BlockState,
  type BlockType,
  type LinkTarget,
  type ListSort,
  type SectionState,
  type SectionWarning,
  type StructuredState,
} from '@/lib/sections'
import { useContentTypes, useTagGroups } from '../../queries'
import { LinkedPage } from './links'

type ErrorFor = (path: string) => string | undefined
type WarningFor = (path: string) => string | undefined

// More than this many sections load folded, so a long page opens calm.
const FOLD_FROM = 4

// An image block's shapes are the same on every page (TextSection.tsx).
const IMAGE_BLOCK_POSITION = slotFor('imageBlock', '', '')

const ADD_BLOCKS: BlockType[] = ['TEXT', 'IMAGE', 'VIDEO', 'LINK', 'CONTENT_REFERENCE']

const warningProps = (warning: string | undefined) =>
  warning ? { formHelperText: { sx: { color: 'warning.dark' } } } : undefined

/**
 * The page body (cms-guide.md §3.5): an ordered list of sections, each with
 * a title and an on/off switch, holding either blocks written for this page
 * (SPECIFIC) or a list of other pages (STRUCTURED). Rows are keyed by the
 * form's own keys: the backend's section ids change on every save (§7.2).
 */
export function SectionsPanel({
  sections,
  slug,
  typeKey,
  onChange,
  readOnly,
  errorFor,
  errorPaths,
  warnings,
}: {
  sections: SectionState[]
  slug: string
  /** The page's content type: a person's page marks no standfirst. */
  typeKey?: string
  onChange: (sections: SectionState[]) => void
  readOnly: boolean
  errorFor: ErrorFor
  /** The paths with an error: their sections open, and say so when folded. */
  errorPaths: Record<string, unknown>
  warnings: SectionWarning[]
}) {
  const [folded, setFolded] = useState<ReadonlySet<string>>(
    () => new Set(sections.length >= FOLD_FROM ? sections.map((s) => s.key) : []),
  )
  // A refused save opens the sections it names (adjusting state on a new
  // set of errors, not in an effect: react.dev "You might not need an effect").
  const [seenErrors, setSeenErrors] = useState(errorPaths)
  if (seenErrors !== errorPaths) {
    setSeenErrors(errorPaths)
    const failing = sections.filter((_, i) => hasUnder(errorPaths, `sections[${i}]`))
    if (failing.length)
      setFolded((f) => new Set([...f].filter((k) => !failing.some((s) => s.key === k))))
  }

  const warningFor: WarningFor = (path) => {
    const found = warnings.filter((w) => w.path === path).map((w) => w.message)
    return found.length ? found.join(' ') : undefined
  }
  const set = (key: string, next: SectionState) =>
    onChange(sections.map((s) => (s.key === key ? next : s)))
  const move = (from: number, to: number) => onChange(moved(sections, from, to))
  const drag = useDragSort('section', move)
  const standfirst = standfirstKey(sections, typeKey)
  const toggle = (key: string) =>
    setFolded((f) => {
      const next = new Set(f)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  const add = (type: SectionState['sectionType']) => onChange([...sections, newSection(type)])

  return (
    <Panel
      title="Sections"
      actions={
        sections.length > 1 && (
          <Stack direction="row" spacing={1}>
            <Button size="small" onClick={() => setFolded(new Set())}>
              Open all
            </Button>
            <Button size="small" onClick={() => setFolded(new Set(sections.map((s) => s.key)))}>
              Fold all
            </Button>
          </Stack>
        )
      }
    >
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        The page body, in order. A switched-off section stays here but isn’t on the website.
      </Typography>
      {warningFor('sections') && <Notice severity="warning">{warningFor('sections')}</Notice>}
      {errorFor('sections') && <Notice severity="error">{errorFor('sections')}</Notice>}
      <Stack spacing={1.5} role="list" aria-label="Sections">
        {sections.length === 0 && (
          <Typography variant="body2" color="text.secondary">
            None
          </Typography>
        )}
        {sections.map((section, i) => (
          <SectionCard
            key={section.key}
            section={section}
            index={i}
            count={sections.length}
            open={!folded.has(section.key)}
            onToggle={() => toggle(section.key)}
            onChange={(next) => set(section.key, next)}
            onMove={move}
            onRemove={() => onChange(sections.filter((s) => s.key !== section.key))}
            drag={drag}
            readOnly={readOnly}
            errorFor={errorFor}
            warningFor={warningFor}
            hasError={hasUnder(errorPaths, `sections[${i}]`)}
            standfirst={standfirst}
            slug={slug}
          />
        ))}
      </Stack>
      {!readOnly && sections.length < MAX_SECTIONS && (
        <Stack direction="row" spacing={1} sx={{ mt: 2, flexWrap: 'wrap' }} useFlexGap>
          <Button
            size="small"
            variant="outlined"
            startIcon={<AddOutlined />}
            onClick={() => add('SPECIFIC')}
          >
            Add a section with blocks
          </Button>
          {/* §3.5: Home has no list sections; its tiles come from featured and tags. */}
          {slug !== 'home' && (
            <Button
              size="small"
              variant="outlined"
              startIcon={<AddOutlined />}
              onClick={() => add('STRUCTURED')}
            >
              Add a list section
            </Button>
          )}
        </Stack>
      )}
    </Panel>
  )
}

/** Whether any path is the given one or inside it. `sections[1]` doesn't take `sections[10]`. */
function hasUnder(paths: Record<string, unknown>, prefix: string) {
  return Object.keys(paths).some(
    (p) => p === prefix || p.startsWith(`${prefix}.`) || p.startsWith(`${prefix}[`),
  )
}

function SectionCard({
  section,
  index,
  count,
  open,
  onToggle,
  onChange,
  onMove,
  onRemove,
  drag,
  readOnly,
  errorFor,
  warningFor,
  hasError,
  standfirst,
  slug,
}: {
  section: SectionState
  index: number
  count: number
  open: boolean
  onToggle: () => void
  onChange: (next: SectionState) => void
  onMove: (from: number, to: number) => void
  onRemove: () => void
  drag: ReturnType<typeof useDragSort>
  readOnly: boolean
  errorFor: ErrorFor
  warningFor: WarningFor
  hasError: boolean
  standfirst: string | null
  slug: string
}) {
  const at = `sections[${index}]`
  const name = `section ${index + 1}`
  const heading = section.title?.trim() || 'Untitled'
  const blocks = section.blocks.length
  const kind =
    section.sectionType === 'STRUCTURED' ? 'List' : blocks === 1 ? '1 block' : `${blocks} blocks`
  const titleWarning = warningFor(`${at}.title`)

  return (
    <Paper
      variant="outlined"
      role="listitem"
      aria-label={`Section ${index + 1}: ${heading}`}
      {...(readOnly ? {} : drag.rowProps(index))}
      sx={{
        borderColor: drag.over === index ? 'primary.main' : hasError ? 'error.main' : 'divider',
        opacity: drag.dragging === index ? 0.5 : 1,
        bgcolor: section.isEnabled ? undefined : 'action.hover',
      }}
    >
      <Stack
        direction="row"
        spacing={1}
        data-sort-preview=""
        sx={{ alignItems: 'center', px: 1, py: 0.5, bgcolor: 'background.paper' }}
      >
        {!readOnly && <DragHandle name={name} {...drag.handleProps(index)} />}
        <IconButton
          size="small"
          onClick={onToggle}
          aria-expanded={open}
          aria-label={`${open ? 'Fold' : 'Open'} ${name}`}
        >
          {open ? <ExpandLessOutlined fontSize="small" /> : <ExpandMoreOutlined fontSize="small" />}
        </IconButton>
        <Box sx={{ flex: 1, minWidth: 0, cursor: 'pointer' }} onClick={onToggle}>
          <Typography
            noWrap
            sx={{ fontWeight: 500, color: section.title?.trim() ? undefined : 'text.secondary' }}
          >
            {index + 1}. {heading}
          </Typography>
        </Box>
        <Chip size="small" variant="outlined" label={kind} />
        {!section.isEnabled && <Chip size="small" label="Off" />}
        {titleWarning && !open && (
          <Chip size="small" color="warning" variant="outlined" label="No title" />
        )}
        {hasError && <Chip size="small" color="error" variant="outlined" label="Check" />}
        <Switch
          size="small"
          checked={section.isEnabled}
          onChange={(e) => onChange({ ...section, isEnabled: e.target.checked })}
          disabled={readOnly}
          slotProps={{ input: { 'aria-label': `Show ${name} on the website` } }}
        />
        {!readOnly && (
          <RowActions index={index} count={count} name={name} onMove={onMove} onRemove={onRemove} />
        )}
      </Stack>
      <Collapse in={open} unmountOnExit>
        <Box sx={{ px: { xs: 1.5, sm: 2 }, pb: 2, pt: 1 }}>
          {errorFor(at) && <Notice severity="error">{errorFor(at)}</Notice>}
          <OptionalText
            label="Section title"
            size="small"
            value={section.title}
            onChange={(title) => onChange({ ...section, title })}
            readOnly={readOnly}
            error={errorFor(`${at}.title`)}
            helperText={titleWarning}
            slotProps={warningProps(titleWarning)}
          />
          <HindiText
            label="Section title"
            size="small"
            value={section.titleHi}
            onChange={(titleHi) => onChange({ ...section, titleHi })}
            error={errorFor(`${at}.titleHi`)}
          />
          <Box sx={{ mt: 2 }}>
            {section.sectionType === 'SPECIFIC' ? (
              <BlocksEditor
                sectionKey={section.key}
                sectionIndex={index}
                blocks={section.blocks}
                onChange={(next) => onChange({ ...section, blocks: next })}
                readOnly={readOnly}
                errorFor={errorFor}
                warningFor={warningFor}
                standfirst={standfirst}
              />
            ) : (
              section.structured && (
                <StructuredEditor
                  at={`${at}.structured`}
                  value={section.structured}
                  onChange={(structured) => onChange({ ...section, structured })}
                  readOnly={readOnly}
                  errorFor={errorFor}
                  slug={slug}
                />
              )
            )}
          </Box>
        </Box>
      </Collapse>
    </Paper>
  )
}

function BlocksEditor({
  sectionKey,
  sectionIndex,
  blocks,
  onChange,
  readOnly,
  errorFor,
  warningFor,
  standfirst,
}: {
  sectionKey: string
  sectionIndex: number
  blocks: BlockState[]
  onChange: (blocks: BlockState[]) => void
  readOnly: boolean
  errorFor: ErrorFor
  warningFor: WarningFor
  standfirst: string | null
}) {
  const at = `sections[${sectionIndex}]`
  const move = (from: number, to: number) => onChange(moved(blocks, from, to))
  // Each section its own group: a block is moved within its section only.
  const drag = useDragSort(`block-${sectionKey}`, move)
  const countWarning = warningFor(`${at}.blocks`)
  return (
    <Box>
      {countWarning && <Notice severity="warning">{countWarning}</Notice>}
      <Stack spacing={1.5} role="list" aria-label={`Blocks of section ${sectionIndex + 1}`}>
        {blocks.length === 0 && (
          <Typography variant="body2" color="text.secondary">
            No blocks yet.
          </Typography>
        )}
        {blocks.map((block, j) => (
          <Box
            key={block.key}
            role="listitem"
            aria-label={`Block ${j + 1}: ${BLOCK_LABEL[block.blockType]}`}
            {...(readOnly ? {} : drag.rowProps(j))}
            sx={{
              pl: 1.5,
              pr: 0.5,
              py: 1,
              borderLeft: 3,
              borderColor: drag.over === j ? 'primary.main' : 'divider',
              opacity: drag.dragging === j ? 0.5 : 1,
            }}
          >
            <Stack
              direction="row"
              spacing={1}
              data-sort-preview=""
              sx={{ alignItems: 'center', mb: 1, bgcolor: 'background.paper' }}
            >
              {!readOnly && (
                <DragHandle
                  name={`block ${j + 1} of section ${sectionIndex + 1}`}
                  {...drag.handleProps(j)}
                />
              )}
              <Typography variant="subtitle2" sx={{ flex: 1 }}>
                {BLOCK_LABEL[block.blockType]}
                {block.key === standfirst && (
                  <Chip
                    size="small"
                    color="info"
                    variant="outlined"
                    label="Standfirst"
                    sx={{ ml: 1 }}
                  />
                )}
              </Typography>
              {!readOnly && (
                <RowActions
                  index={j}
                  count={blocks.length}
                  name={`block ${j + 1} of section ${sectionIndex + 1}`}
                  onMove={move}
                  onRemove={() => onChange(blocks.filter((b) => b.key !== block.key))}
                />
              )}
            </Stack>
            <BlockFields
              at={`${at}.blocks[${j}]`}
              block={block}
              onChange={(next) => onChange(blocks.map((b) => (b.key === block.key ? next : b)))}
              readOnly={readOnly}
              errorFor={errorFor}
              warningFor={warningFor}
              standfirst={block.key === standfirst}
            />
          </Box>
        ))}
      </Stack>
      {errorFor(`${at}.blocks`) && (
        <FormHelperText error>{errorFor(`${at}.blocks`)}</FormHelperText>
      )}
      {!readOnly && blocks.length < MAX_BLOCKS && (
        <Stack
          direction="row"
          spacing={1}
          sx={{ mt: 1.5, flexWrap: 'wrap' }}
          useFlexGap
          role="group"
          aria-label={`Add a block to section ${sectionIndex + 1}`}
        >
          {ADD_BLOCKS.map((type) => (
            <Button
              key={type}
              size="small"
              startIcon={<AddOutlined fontSize="small" />}
              onClick={() => onChange([...blocks, newBlock(type)])}
            >
              {BLOCK_LABEL[type]}
            </Button>
          ))}
        </Stack>
      )}
    </Box>
  )
}

const LINK_TARGET_LABEL: Record<LinkTarget, string> = {
  page: 'A page',
  document: 'A document',
  url: 'An address',
}

function BlockFields({
  at,
  block,
  onChange,
  readOnly,
  errorFor,
  warningFor,
  standfirst,
}: {
  at: string
  block: BlockState
  onChange: (next: BlockState) => void
  readOnly: boolean
  errorFor: ErrorFor
  warningFor: WarningFor
  standfirst: boolean
}) {
  const blockError = errorFor(at)
  switch (block.blockType) {
    case 'TEXT':
      return (
        <>
          <RichTextEditor
            label="Text"
            value={block.text}
            onChange={(text) => onChange({ ...block, text })}
            required
            readOnly={readOnly}
            error={errorFor(`${at}.text`) ?? blockError}
          />
          {standfirst && (
            <FormHelperText>
              The standfirst: most pages show the first text of the first section under the page
              title, and the rest as the body.
            </FormHelperText>
          )}
          <HindiRichText
            label="Text"
            value={block.textHi}
            onChange={(textHi) => onChange({ ...block, textHi })}
            error={errorFor(`${at}.textHi`)}
          />
        </>
      )
    case 'IMAGE':
    case 'VIDEO':
      return (
        <MediaField
          label={BLOCK_LABEL[block.blockType]}
          accept={block.blockType === 'IMAGE' ? 'images' : 'videos'}
          value={block.media}
          onChange={(media) => onChange({ ...block, media })}
          readOnly={readOnly}
          error={errorFor(`${at}.mediaId`) ?? blockError}
          position={block.blockType === 'IMAGE' ? IMAGE_BLOCK_POSITION : undefined}
        />
      )
    case 'CONTENT_REFERENCE':
      return (
        <PagePick
          label="Page shown as a card"
          value={block.item}
          onChange={(item) => onChange({ ...block, item })}
          readOnly={readOnly}
          error={errorFor(`${at}.itemId`) ?? blockError}
        />
      )
    case 'LINK': {
      const labelWarning = warningFor(`${at}.text`)
      const hindiWarning = warningFor(`${at}.textHi`)
      return (
        <Stack spacing={1.5}>
          <Box>
            <OptionalText
              label="Label"
              size="small"
              required
              value={block.text}
              onChange={(text) => onChange({ ...block, text })}
              readOnly={readOnly}
              error={errorFor(`${at}.text`)}
              helperText={labelWarning ?? 'No arrows: the website draws them.'}
              slotProps={warningProps(labelWarning)}
            />
            <HindiText
              label="Label"
              size="small"
              value={block.textHi}
              onChange={(textHi) => onChange({ ...block, textHi })}
              error={errorFor(`${at}.textHi`) ?? hindiWarning}
            />
          </Box>
          <ToggleButtonGroup
            exclusive
            size="small"
            value={block.linkTarget}
            onChange={(_, next: LinkTarget | null) => next && onChange(withLinkTarget(block, next))}
            disabled={readOnly}
            aria-label="Link to"
          >
            {(Object.keys(LINK_TARGET_LABEL) as LinkTarget[]).map((t) => (
              <ToggleButton key={t} value={t}>
                {LINK_TARGET_LABEL[t]}
              </ToggleButton>
            ))}
          </ToggleButtonGroup>
          {block.linkTarget === 'page' && (
            <PagePick
              label="Page"
              value={block.item}
              onChange={(item) => onChange({ ...block, item })}
              readOnly={readOnly}
              error={errorFor(`${at}.itemId`) ?? blockError}
            />
          )}
          {block.linkTarget === 'document' && (
            <MediaField
              label="Document"
              accept="documents"
              value={block.media}
              onChange={(media) => onChange({ ...block, media })}
              readOnly={readOnly}
              error={errorFor(`${at}.mediaId`) ?? blockError}
            />
          )}
          {block.linkTarget === 'url' && (
            <OptionalText
              label="Address"
              size="small"
              required
              value={block.url}
              onChange={(url) => onChange({ ...block, url })}
              readOnly={readOnly}
              error={errorFor(`${at}.url`) ?? blockError}
              helperText="https://…, http://… or mailto:…"
            />
          )}
        </Stack>
      )
    }
  }
}

/** A page of any type, with a word when it isn't on the website. */
function PagePick({
  label,
  value,
  onChange,
  readOnly,
  error,
}: {
  label: string
  value: ItemRef | null
  onChange: (item: ItemRef | null) => void
  readOnly: boolean
  error?: string
}) {
  const warning = value && linkWarning(value)
  return (
    <Box>
      <AnyPagePicker
        label={label}
        value={value}
        onChange={onChange}
        readOnly={readOnly}
        error={error}
      />
      {warning && <FormHelperText sx={{ color: 'warning.dark' }}>{warning.detail}</FormHelperText>}
    </Box>
  )
}

const SORTS = Object.keys(SORT_LABEL) as ListSort[]

/** A STRUCTURED section (§3.5): cards of another type, hand-picked or by a rule. */
function StructuredEditor({
  at,
  value,
  onChange,
  readOnly,
  errorFor,
  slug,
}: {
  at: string
  value: StructuredState
  onChange: (next: StructuredState) => void
  readOnly: boolean
  errorFor: ErrorFor
  slug: string
}) {
  const types = useContentTypes()
  const typeOptions = (types.data ?? []).map((t) => ({ key: t.key, displayName: t.displayName }))
  if (value.contentType && !typeOptions.some((t) => t.key === value.contentType?.key))
    typeOptions.push(value.contentType)
  const set = (patch: Partial<StructuredState>) => onChange({ ...value, ...patch })
  const moveItem = (from: number, to: number) => set({ items: moved(value.items, from, to) })
  const drag = useDragSort(`items-${at}`, moveItem)

  return (
    <Stack spacing={2}>
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        spacing={2}
        sx={{ alignItems: { sm: 'center' } }}
      >
        <TextField
          select
          required
          size="small"
          label="Content type"
          value={value.contentType?.key ?? ''}
          onChange={(e) =>
            set({ contentType: typeOptions.find((t) => t.key === e.target.value) ?? null })
          }
          error={!!errorFor(`${at}.contentTypeKey`)}
          helperText={
            errorFor(`${at}.contentTypeKey`) ??
            (value.mode === 'CURATED'
              ? 'Labels the list; picked pages may be of any type.'
              : undefined)
          }
          slotProps={{ input: { readOnly } }}
          sx={{ minWidth: 220 }}
        >
          {typeOptions.map((t) => (
            <MenuItem key={t.key} value={t.key}>
              {t.displayName}
            </MenuItem>
          ))}
        </TextField>
        <ToggleButtonGroup
          exclusive
          size="small"
          value={value.mode}
          onChange={(_, mode: StructuredState['mode'] | null) => mode && set({ mode })}
          disabled={readOnly}
          aria-label="How the list is chosen"
        >
          <ToggleButton value="CURATED">Hand-picked</ToggleButton>
          <ToggleButton value="DYNAMIC">By a rule</ToggleButton>
        </ToggleButtonGroup>
      </Stack>

      {value.mode === 'CURATED' ? (
        <Box>
          <Stack
            component="ol"
            spacing={0.5}
            aria-label="Picked pages"
            sx={{ m: 0, mb: 1, pl: 0, listStyle: 'none' }}
          >
            {value.items.length === 0 && (
              <Typography variant="body2" color="text.secondary">
                No pages picked yet.
              </Typography>
            )}
            {value.items.map((item, i) => (
              <Stack
                component="li"
                key={item.id}
                direction="row"
                spacing={1}
                {...(readOnly ? {} : drag.rowProps(i))}
                sx={{
                  alignItems: 'center',
                  py: 0.25,
                  borderBottom: 1,
                  borderColor: drag.over === i ? 'primary.main' : 'divider',
                }}
              >
                {!readOnly && <DragHandle name={item.title} {...drag.handleProps(i)} />}
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <LinkedPage item={item} />
                </Box>
                {!readOnly && (
                  <RowActions
                    index={i}
                    count={value.items.length}
                    name={item.title}
                    onMove={moveItem}
                    onRemove={() => set({ items: value.items.filter((x) => x.id !== item.id) })}
                  />
                )}
              </Stack>
            ))}
          </Stack>
          {!readOnly && value.items.length < MAX_CURATED && (
            <AnyPagePicker
              label="Add a page"
              value={null}
              clearOnPick
              defaultType={value.contentType?.key}
              exclude={value.items.map((x) => x.id)}
              onChange={(item) => item && set({ items: [...value.items, item] })}
            />
          )}
          {errorFor(`${at}.itemIds`) && (
            <FormHelperText error>{errorFor(`${at}.itemIds`)}</FormHelperText>
          )}
        </Box>
      ) : (
        <DynamicRule value={value} set={set} readOnly={readOnly} at={at} errorFor={errorFor} />
      )}

      <IntegerInput
        label="Show at most"
        size="small"
        value={value.resultLimit}
        onChange={(resultLimit) => set({ resultLimit })}
        readOnly={readOnly}
        error={errorFor(`${at}.resultLimit`)}
        helperText={
          value.mode === 'CURATED'
            ? 'Optional. Empty shows every picked page.'
            : '1 to 200. Empty shows 12.'
        }
        sx={{ maxWidth: 260 }}
      />
      {errorFor(at) && <FormHelperText error>{errorFor(at)}</FormHelperText>}
      {slug === 'home' && (
        <FormHelperText sx={{ color: 'warning.dark' }}>
          Home’s tiles come from featured and tags, not from list sections (cms-guide §3.5).
        </FormHelperText>
      )}
    </Stack>
  )
}

/** §7.4 DYNAMIC: featured and/or one tag, a sort, and a limit. */
function DynamicRule({
  value,
  set,
  readOnly,
  at,
  errorFor,
}: {
  value: StructuredState
  set: (patch: Partial<StructuredState>) => void
  readOnly: boolean
  at: string
  errorFor: ErrorFor
}) {
  const groups = useTagGroups()
  const tags = (groups.data ?? []).flatMap((g) =>
    g.tags.map((t) => ({ slug: t.slug, name: t.name, group: g.name })),
  )
  const slug =
    typeof value.filter?.taxonomyTermSlug === 'string' ? value.filter.taxonomyTermSlug : null
  const tag = slug ? (tags.find((t) => t.slug === slug) ?? { slug, name: slug, group: '' }) : null
  const sort = value.sort ?? ''
  return (
    <Stack spacing={2}>
      <FormControlLabel
        control={
          <Checkbox
            checked={value.filter?.isFeatured === true}
            onChange={(e) =>
              set({ filter: withFilter(value.filter, 'isFeatured', e.target.checked || undefined) })
            }
            disabled={readOnly}
          />
        }
        label="Featured pages only"
      />
      <Autocomplete
        size="small"
        options={tags}
        value={tag}
        onChange={(_, next) =>
          set({ filter: withFilter(value.filter, 'taxonomyTermSlug', next?.slug) })
        }
        groupBy={(t) => t.group}
        getOptionLabel={(t) => t.name}
        getOptionKey={(t) => t.slug}
        isOptionEqualToValue={(a, b) => a.slug === b.slug}
        loading={groups.isLoading}
        readOnly={readOnly}
        renderInput={(params) => (
          <TextField
            {...params}
            label="With the tag"
            error={!!errorFor(`${at}.filter`)}
            helperText={errorFor(`${at}.filter`) ?? 'Optional. One tag.'}
          />
        )}
        sx={{ maxWidth: 420 }}
      />
      <TextField
        select
        size="small"
        label="Sort"
        value={sort}
        onChange={(e) => set({ sort: e.target.value || null })}
        error={!!errorFor(`${at}.sort`)}
        helperText={errorFor(`${at}.sort`)}
        slotProps={{ input: { readOnly } }}
        sx={{ maxWidth: 260 }}
      >
        {!SORTS.includes(sort as ListSort) && <MenuItem value={sort}>{sort || 'Not set'}</MenuItem>}
        {SORTS.map((s) => (
          <MenuItem key={s} value={s}>
            {SORT_LABEL[s]}
          </MenuItem>
        ))}
      </TextField>
    </Stack>
  )
}
