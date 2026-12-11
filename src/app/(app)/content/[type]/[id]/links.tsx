'use client'

import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Chip from '@mui/material/Chip'
import FormHelperText from '@mui/material/FormHelperText'
import Link from '@mui/material/Link'
import Stack from '@mui/material/Stack'
import Typography from '@mui/material/Typography'
import NextLink from 'next/link'
import { useState } from 'react'
import { ContentPicker } from '@/components/content/ContentPicker'
import {
  DateTimeInput,
  moved,
  OptionalText,
  RequiredText,
  RowActions,
} from '@/components/editor/inputs'
import { HindiText, WithHindi } from '@/components/editor/hindi'
import { MediaField } from '@/components/editor/MediaField'
import { Panel } from '@/components/ui'
import {
  newKey,
  type Item,
  type ItemRef,
  type LinkDefinition,
  type LinkValue,
  type PersonLink,
  type PositionLink,
  type ScheduleLink,
} from '@/lib/content-form'
import { contentItemHref, linkWarning } from '@/lib/content-links'
import { useContentTypes } from '../../queries'

type ErrorFor = (path: string) => string | undefined

/**
 * The page's links to other pages, as /form lists them (cms-guide.md §7.5):
 * the editable ones with pickers, the others listed with where they are edited.
 */
export function LinksPanel({
  definitions,
  links,
  loaded,
  onChange,
  readOnly,
  errorFor,
}: {
  definitions: LinkDefinition[]
  links: Record<string, LinkValue>
  loaded: Item['links']
  onChange: (name: string, next: LinkValue) => void
  readOnly: boolean
  errorFor: ErrorFor
}) {
  const types = useContentTypes()
  const typeName = (key?: string) =>
    types.data?.find((t) => t.key === key)?.displayName ?? key ?? ''
  if (definitions.length === 0) return null
  return (
    <Panel title="Links">
      <Stack spacing={3}>
        {definitions.map((def) =>
          def.editable && links[def.name] ? (
            <EditableLink
              key={def.name}
              def={def}
              value={links[def.name]}
              onChange={(next) => onChange(def.name, next)}
              readOnly={readOnly}
              errorFor={errorFor}
              typeName={typeName}
            />
          ) : (
            <ShownOnly
              key={def.name}
              def={def}
              raw={loaded[def.name]}
              editedOn={typeName(def.editedOn)}
            />
          ),
        )}
      </Stack>
    </Panel>
  )
}

function LinkHeading({ def, hint }: { def: LinkDefinition; hint?: string }) {
  return (
    <Box sx={{ mb: 1 }}>
      <Typography variant="subtitle1" component="h3">
        {def.label}
        {def.required && (
          <Box component="span" aria-hidden sx={{ color: 'error.main' }}>
            {' *'}
          </Box>
        )}
      </Typography>
      {hint && (
        <Typography variant="body2" color="text.secondary">
          {hint}
        </Typography>
      )}
    </Box>
  )
}

/** A linked page by its title, with a warning when it isn't on the website. */
export function LinkedPage({ item }: { item: ItemRef }) {
  const warning = linkWarning(item)
  return (
    <Box sx={{ minWidth: 0 }}>
      <Link component={NextLink} href={contentItemHref(item)} underline="hover">
        {item.title}
      </Link>
      {warning && (
        <Chip
          label={warning.label}
          title={warning.detail}
          size="small"
          color={item.deleted ? 'error' : 'warning'}
          variant="outlined"
          sx={{ ml: 1 }}
        />
      )}
    </Box>
  )
}

function ShownOnly({
  def,
  raw,
  editedOn,
}: {
  def: LinkDefinition
  raw: unknown
  editedOn: string
}) {
  const items = shownItems(raw)
  return (
    <Box>
      <LinkHeading def={def} hint={`Shown here; edited on the ${editedOn} page.`} />
      {items.length === 0 ? (
        <Typography variant="body2" color="text.secondary">
          None
        </Typography>
      ) : (
        <Stack component="ul" spacing={0.5} sx={{ m: 0, pl: 2.5 }} aria-label={def.label}>
          {items.map(({ item, note }) => (
            <li key={item.id}>
              <Stack direction="row" spacing={1} sx={{ alignItems: 'baseline', flexWrap: 'wrap' }}>
                <LinkedPage item={item} />
                {note && (
                  <Typography variant="body2" color="text.secondary">
                    {note}
                  </Typography>
                )}
              </Stack>
            </li>
          ))}
        </Stack>
      )}
    </Box>
  )
}

// Shown-only links come as the GET has them (cms-guide.md §6): pages, or rows
// that hold one (person programmes: { programme, roleLabel }).
function shownItems(raw: unknown): { item: ItemRef; note?: string }[] {
  const list = Array.isArray(raw) ? raw : raw ? [raw] : []
  return list.flatMap((entry): { item: ItemRef; note?: string }[] => {
    if (!entry || typeof entry !== 'object') return []
    if ('slug' in entry && 'title' in entry) return [{ item: entry as ItemRef }]
    const ref = Object.values(entry).find((v) => v && typeof v === 'object' && 'slug' in v) as
      ItemRef | undefined
    const role = (entry as { roleLabel?: unknown }).roleLabel
    return ref ? [{ item: ref, note: typeof role === 'string' ? role : undefined }] : []
  })
}

function EditableLink({
  def,
  value,
  onChange,
  readOnly,
  errorFor,
  typeName,
}: {
  def: LinkDefinition
  value: LinkValue
  onChange: (next: LinkValue) => void
  readOnly: boolean
  errorFor: ErrorFor
  typeName: (key?: string) => string
}) {
  const path = `links.${def.name}`
  const error = errorFor(path)
  switch (value.kind) {
    case 'item':
      return (
        <Box>
          <LinkHeading def={def} />
          {readOnly ? (
            value.item ? (
              <LinkedPage item={value.item} />
            ) : (
              <Typography color="text.secondary">None</Typography>
            )
          ) : (
            <>
              <ContentPicker
                type={def.targetType}
                label={`Choose a ${typeName(def.targetType).toLowerCase()}`}
                value={value.item}
                onChange={(item) => onChange({ kind: 'item', item })}
                required={def.required}
                error={error}
              />
              {value.item && linkWarning(value.item) && (
                <FormHelperText sx={{ color: 'warning.dark' }}>
                  {linkWarning(value.item)?.detail}
                </FormHelperText>
              )}
            </>
          )}
        </Box>
      )
    case 'items':
      return (
        <ItemsLink
          def={def}
          items={value.items}
          onChange={(items) => onChange({ kind: 'items', items })}
          readOnly={readOnly}
          error={error}
          typeName={typeName}
        />
      )
    case 'people':
      return (
        <PeopleLink
          def={def}
          rows={value.rows}
          onChange={(rows) => onChange({ kind: 'people', rows })}
          readOnly={readOnly}
          errorFor={errorFor}
        />
      )
    case 'positions':
      return (
        <PositionsLink
          def={def}
          rows={value.rows}
          onChange={(rows) => onChange({ kind: 'positions', rows })}
          readOnly={readOnly}
          errorFor={errorFor}
        />
      )
    case 'schedules':
      return (
        <SchedulesLink
          def={def}
          rows={value.rows}
          onChange={(rows) => onChange({ kind: 'schedules', rows })}
          readOnly={readOnly}
          errorFor={errorFor}
        />
      )
    case 'media':
      return (
        <MediaField
          label={def.label}
          accept="images"
          value={value.media}
          onChange={(media) => onChange({ kind: 'media', media })}
          readOnly={readOnly}
          error={error}
        />
      )
  }
}

/** Adds one page at a time; the picker starts empty again after each. */
export function AddPage({
  type,
  label,
  exclude,
  onAdd,
}: {
  type: string | undefined
  label: string
  exclude: number[]
  onAdd: (item: ItemRef) => void
}) {
  const [round, setRound] = useState(0)
  return (
    <ContentPicker
      key={round}
      type={type}
      label={label}
      value={null}
      exclude={exclude}
      size="small"
      onChange={(item) => {
        if (!item) return
        onAdd(item)
        setRound((r) => r + 1)
      }}
    />
  )
}

function ItemsLink({
  def,
  items,
  onChange,
  readOnly,
  error,
  typeName,
}: {
  def: LinkDefinition
  items: ItemRef[]
  onChange: (items: ItemRef[]) => void
  readOnly: boolean
  error?: string
  typeName: (key?: string) => string
}) {
  const noun = typeName(def.targetType).toLowerCase()
  return (
    <Box>
      <LinkHeading def={def} />
      {items.length === 0 && (
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
          None
        </Typography>
      )}
      <Stack
        component="ol"
        spacing={0.5}
        sx={{ m: 0, mb: 1, pl: 0, listStyle: 'none' }}
        aria-label={def.label}
      >
        {items.map((item, index) => (
          <Stack
            component="li"
            key={item.id}
            direction="row"
            spacing={1}
            sx={{
              alignItems: 'center',
              justifyContent: 'space-between',
              py: 0.25,
              borderBottom: 1,
              borderColor: 'divider',
            }}
          >
            <LinkedPage item={item} />
            {!readOnly && (
              <RowActions
                index={index}
                count={items.length}
                name={item.title}
                onMove={(from, to) => onChange(moved(items, from, to))}
                onRemove={() => onChange(items.filter((i) => i.id !== item.id))}
              />
            )}
          </Stack>
        ))}
      </Stack>
      {!readOnly && (
        <AddPage
          type={def.targetType}
          label={`Add a ${noun}`}
          exclude={items.map((i) => i.id)}
          onAdd={(item) => onChange([...items, item])}
        />
      )}
      {error && <FormHelperText error>{error}</FormHelperText>}
    </Box>
  )
}

function PeopleLink({
  def,
  rows,
  onChange,
  readOnly,
  errorFor,
}: {
  def: LinkDefinition
  rows: PersonLink[]
  onChange: (rows: PersonLink[]) => void
  readOnly: boolean
  errorFor: ErrorFor
}) {
  const path = `links.${def.name}`
  const set = (key: string, patch: Partial<PersonLink>) =>
    onChange(rows.map((r) => (r.key === key ? { ...r, ...patch } : r)))
  return (
    <Box>
      <LinkHeading
        def={def}
        hint="Each person with their role on this page, e.g. Programme coordinator."
      />
      <Stack spacing={1.5} sx={{ mb: 1.5 }} role="list" aria-label={def.label}>
        {rows.length === 0 && (
          <Typography variant="body2" color="text.secondary">
            None
          </Typography>
        )}
        {rows.map((row, index) => (
          <Stack
            key={row.key}
            role="listitem"
            direction={{ xs: 'column', sm: 'row' }}
            spacing={1.5}
            sx={{ alignItems: { sm: 'flex-start' } }}
          >
            <Box sx={{ flex: 1, minWidth: 0, pt: { sm: 1 } }}>
              <LinkedPage item={row.person} />
            </Box>
            <WithHindi>
              <OptionalText
                label="Role"
                size="small"
                value={row.roleLabel}
                onChange={(roleLabel) => set(row.key, { roleLabel })}
                readOnly={readOnly}
                error={errorFor(`${path}[${index}]`)}
              />
              <HindiText
                label="Role"
                size="small"
                value={row.roleLabelHi}
                onChange={(roleLabelHi) => set(row.key, { roleLabelHi })}
                error={errorFor(`${path}[${index}].roleLabelHi`)}
              />
            </WithHindi>
            {!readOnly && (
              <RowActions
                index={index}
                count={rows.length}
                name={row.person.title}
                onMove={(from, to) => onChange(moved(rows, from, to))}
                onRemove={() => onChange(rows.filter((r) => r.key !== row.key))}
              />
            )}
          </Stack>
        ))}
      </Stack>
      {!readOnly && (
        <AddPage
          type={def.targetType}
          label="Add a person"
          exclude={rows.map((r) => r.person.id)}
          onAdd={(person) =>
            onChange([...rows, { key: newKey(), person, roleLabel: null, roleLabelHi: null }])
          }
        />
      )}
      {errorFor(path) && <FormHelperText error>{errorFor(path)}</FormHelperText>}
    </Box>
  )
}

function PositionsLink({
  def,
  rows,
  onChange,
  readOnly,
  errorFor,
}: {
  def: LinkDefinition
  rows: PositionLink[]
  onChange: (rows: PositionLink[]) => void
  readOnly: boolean
  errorFor: ErrorFor
}) {
  const path = `links.${def.name}`
  const set = (key: string, patch: Partial<PositionLink>) =>
    onChange(rows.map((r) => (r.key === key ? { ...r, ...patch } : r)))
  return (
    <Box>
      <LinkHeading
        def={def}
        hint="A title such as Director. The same title, and its Hindi, is shared by everyone who holds it."
      />
      <Stack spacing={1.5} sx={{ mb: 1.5 }} role="list" aria-label={def.label}>
        {rows.length === 0 && (
          <Typography variant="body2" color="text.secondary">
            None
          </Typography>
        )}
        {rows.map((row, index) => (
          <Stack
            key={row.key}
            role="listitem"
            direction={{ xs: 'column', md: 'row' }}
            spacing={1.5}
            sx={{ alignItems: { md: 'flex-start' } }}
          >
            <Box sx={{ flex: 2, minWidth: 0 }}>
              <RequiredText
                label="Title"
                size="small"
                value={row.title}
                onChange={(title) => set(row.key, { title })}
                readOnly={readOnly}
                error={errorFor(`${path}[${index}].title`) ?? errorFor(`${path}[${index}]`)}
              />
              <HindiText
                label="Title"
                size="small"
                value={row.titleHi}
                onChange={(titleHi) => set(row.key, { titleHi })}
                error={errorFor(`${path}[${index}].titleHi`)}
              />
            </Box>
            <DateTimeInput
              label="From"
              size="small"
              sx={{ flex: 1 }}
              value={row.startDate}
              onChange={(startDate) => set(row.key, { startDate })}
              readOnly={readOnly}
            />
            <DateTimeInput
              label="Until"
              size="small"
              sx={{ flex: 1 }}
              value={row.endDate}
              onChange={(endDate) => set(row.key, { endDate })}
              readOnly={readOnly}
              error={errorFor(`${path}[${index}].endDate`)}
            />
            {!readOnly && (
              <RowActions
                index={index}
                count={rows.length}
                name={`position ${index + 1}`}
                onMove={(from, to) => onChange(moved(rows, from, to))}
                onRemove={() => onChange(rows.filter((r) => r.key !== row.key))}
              />
            )}
          </Stack>
        ))}
      </Stack>
      {!readOnly && (
        <Button
          size="small"
          variant="outlined"
          onClick={() =>
            onChange([
              ...rows,
              { key: newKey(), title: '', titleHi: null, startDate: null, endDate: null },
            ])
          }
        >
          Add a position
        </Button>
      )}
      {errorFor(path) && <FormHelperText error>{errorFor(path)}</FormHelperText>}
    </Box>
  )
}

function SchedulesLink({
  def,
  rows,
  onChange,
  readOnly,
  errorFor,
}: {
  def: LinkDefinition
  rows: ScheduleLink[]
  onChange: (rows: ScheduleLink[]) => void
  readOnly: boolean
  errorFor: ErrorFor
}) {
  const path = `links.${def.name}`
  const set = (key: string, patch: Partial<ScheduleLink>) =>
    onChange(rows.map((r) => (r.key === key ? { ...r, ...patch } : r)))
  return (
    <Box>
      <LinkHeading
        def={def}
        hint="Where and when the event happens. Each needs a campus and a start."
      />
      <Stack spacing={2} sx={{ mb: 1.5 }} role="list" aria-label={def.label}>
        {rows.length === 0 && (
          <Typography variant="body2" color="text.secondary">
            None
          </Typography>
        )}
        {rows.map((row, index) => (
          <Stack
            key={row.key}
            role="listitem"
            spacing={1.5}
            sx={{ pb: 2, borderBottom: 1, borderColor: 'divider' }}
          >
            <Stack
              direction={{ xs: 'column', md: 'row' }}
              spacing={1.5}
              sx={{ alignItems: { md: 'flex-start' } }}
            >
              <Box sx={{ flex: 1 }}>
                {readOnly ? (
                  row.campus ? (
                    <LinkedPage item={row.campus} />
                  ) : (
                    <Typography color="text.secondary">No campus</Typography>
                  )
                ) : (
                  <ContentPicker
                    type={def.targetType}
                    label="Campus"
                    size="small"
                    required
                    value={row.campus}
                    onChange={(campus) => set(row.key, { campus })}
                    error={errorFor(`${path}[${index}].campusId`)}
                  />
                )}
              </Box>
              <OptionalText
                label="Venue"
                size="small"
                sx={{ flex: 1 }}
                value={row.venue}
                onChange={(venue) => set(row.key, { venue })}
                readOnly={readOnly}
              />
              {!readOnly && (
                <RowActions
                  index={index}
                  count={rows.length}
                  name={`schedule ${index + 1}`}
                  onMove={(from, to) => onChange(moved(rows, from, to))}
                  onRemove={() => onChange(rows.filter((r) => r.key !== row.key))}
                />
              )}
            </Stack>
            <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5}>
              <DateTimeInput
                label="Starts"
                size="small"
                required
                value={row.startDate}
                onChange={(startDate) => set(row.key, { startDate })}
                readOnly={readOnly}
                error={errorFor(`${path}[${index}].startDate`)}
              />
              <DateTimeInput
                label="Ends"
                size="small"
                value={row.endDate}
                onChange={(endDate) => set(row.key, { endDate })}
                readOnly={readOnly}
                error={errorFor(`${path}[${index}].endDate`)}
              />
            </Stack>
          </Stack>
        ))}
      </Stack>
      {!readOnly && (
        <Button
          size="small"
          variant="outlined"
          onClick={() =>
            onChange([
              ...rows,
              { key: newKey(), campus: null, venue: null, startDate: null, endDate: null },
            ])
          }
        >
          Add a schedule
        </Button>
      )}
      {errorFor(path) && <FormHelperText error>{errorFor(path)}</FormHelperText>}
    </Box>
  )
}
