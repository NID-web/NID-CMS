'use client'

import ArrowDownwardOutlined from '@mui/icons-material/ArrowDownwardOutlined'
import ArrowUpwardOutlined from '@mui/icons-material/ArrowUpwardOutlined'
import DeleteOutlineOutlined from '@mui/icons-material/DeleteOutlineOutlined'
import DragIndicatorOutlined from '@mui/icons-material/DragIndicatorOutlined'
import Box from '@mui/material/Box'
import IconButton from '@mui/material/IconButton'
import Stack from '@mui/material/Stack'
import TextField, { type TextFieldProps } from '@mui/material/TextField'
import Tooltip from '@mui/material/Tooltip'
import type { DragEvent } from 'react'

// The editor's plain inputs. Each keeps the value it was given until someone
// types in it, so a page saved without changes sends back exactly what it
// loaded (lib/content-form.ts): a date keeps its seconds, "" stays "".

type Common = Omit<TextFieldProps, 'value' | 'onChange' | 'error'> & {
  readOnly?: boolean
  error?: string
}

function base({ readOnly, error, helperText, slotProps, ...rest }: Common) {
  return {
    ...rest,
    fullWidth: rest.fullWidth ?? true,
    error: !!error,
    helperText: error ?? helperText,
    slotProps: { ...slotProps, input: { readOnly, ...(slotProps?.input as object) } },
  }
}

/** Text that may be empty: clearing it gives null, the backend's "none". */
export function OptionalText({
  value,
  onChange,
  ...props
}: Common & { value: string | null; onChange: (next: string | null) => void }) {
  return (
    <TextField
      {...base(props)}
      value={value ?? ''}
      onChange={(e) => onChange(e.target.value === '' ? null : e.target.value)}
    />
  )
}

/** Text that is always sent as a string (a title, a fact's label). */
export function RequiredText({
  value,
  onChange,
  ...props
}: Common & { value: string; onChange: (next: string) => void }) {
  return (
    <TextField {...base(props)} required value={value} onChange={(e) => onChange(e.target.value)} />
  )
}

/** A whole number or nothing. */
export function IntegerInput({
  value,
  onChange,
  ...props
}: Common & { value: number | null; onChange: (next: number | null) => void }) {
  return (
    <TextField
      {...base(props)}
      type="number"
      value={value ?? ''}
      onChange={(e) => {
        const raw = e.target.value
        if (raw === '') onChange(null)
        else if (/^-?\d+$/.test(raw)) onChange(Number(raw))
      }}
      slotProps={{ htmlInput: { step: 1 }, input: { readOnly: props.readOnly } }}
    />
  )
}

const pad = (n: number) => String(n).padStart(2, '0')

/** An ISO time as the browser's date-time input shows it, in local time. */
export function toLocalInput(iso: string | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** The input's local time as ISO, or null when cleared. */
export function fromLocalInput(local: string): string | null {
  if (!local) return null
  const d = new Date(local)
  return Number.isNaN(d.getTime()) ? null : d.toISOString()
}

/** A date and time, shown in local time and kept as ISO 8601 (§7.4). */
export function DateTimeInput({
  value,
  onChange,
  ...props
}: Common & { value: string | null; onChange: (next: string | null) => void }) {
  const b = base(props)
  return (
    <TextField
      {...b}
      type="datetime-local"
      value={toLocalInput(value)}
      onChange={(e) => onChange(fromLocalInput(e.target.value))}
      slotProps={{ ...b.slotProps, inputLabel: { shrink: true } }}
    />
  )
}

/** Move up, move down and remove, for one row of an ordered list. */
export function RowActions({
  index,
  count,
  name,
  onMove,
  onRemove,
}: {
  index: number
  count: number
  /** What the row is, for the buttons' names: "fact 2". */
  name: string
  onMove: (from: number, to: number) => void
  onRemove: () => void
}) {
  return (
    <Stack direction="row" sx={{ flexShrink: 0, alignItems: 'center' }}>
      <Tooltip title="Move up">
        <span>
          <IconButton
            size="small"
            aria-label={`Move ${name} up`}
            disabled={index === 0}
            onClick={() => onMove(index, index - 1)}
          >
            <ArrowUpwardOutlined fontSize="small" />
          </IconButton>
        </span>
      </Tooltip>
      <Tooltip title="Move down">
        <span>
          <IconButton
            size="small"
            aria-label={`Move ${name} down`}
            disabled={index === count - 1}
            onClick={() => onMove(index, index + 1)}
          >
            <ArrowDownwardOutlined fontSize="small" />
          </IconButton>
        </span>
      </Tooltip>
      <Tooltip title="Remove">
        <IconButton size="small" aria-label={`Remove ${name}`} onClick={onRemove}>
          <DeleteOutlineOutlined fontSize="small" />
        </IconButton>
      </Tooltip>
    </Stack>
  )
}

/** The list with one row moved. */
export function moved<T>(list: readonly T[], from: number, to: number): T[] {
  const next = [...list]
  const [row] = next.splice(from, 1)
  next.splice(to, 0, row)
  return next
}

/** The grip a row is dragged by (useDragSort); the buttons beside it do the same by keyboard. */
export function DragHandle({
  name,
  ...props
}: {
  /** What the row is: "section 2". */
  name: string
  draggable: boolean
  onDragStart: (e: DragEvent<HTMLElement>) => void
  onDragEnd: () => void
}) {
  return (
    <Tooltip title="Drag to move">
      <Box
        {...props}
        component="span"
        aria-label={`Drag ${name}`}
        sx={{ display: 'inline-flex', cursor: 'grab', color: 'text.secondary', p: 0.5 }}
      >
        <DragIndicatorOutlined fontSize="small" />
      </Box>
    </Tooltip>
  )
}
