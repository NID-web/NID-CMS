'use client'

import Box from '@mui/material/Box'
import MenuItem from '@mui/material/MenuItem'
import Stack from '@mui/material/Stack'
import TextField from '@mui/material/TextField'
import { HindiRichText, HindiText } from '@/components/editor/hindi'
import { DateTimeInput, IntegerInput, OptionalText } from '@/components/editor/inputs'
import { RichTextEditor } from '@/components/editor/RichTextEditor'
import { Panel } from '@/components/ui'
import type { FieldDefinition } from '@/lib/content-form'

/**
 * The type's own fields, one control per kind /form gives
 * (FieldDefinitionDto.kind, cms-guide.md §7.1), each marked `hindi: true`
 * with its Hindi partner `<name>Hi` under it (§11.3).
 */
export function TypeFieldsPanel({
  title,
  definitions,
  fields,
  onChange,
  readOnly,
  errorFor,
}: {
  title: string
  definitions: FieldDefinition[]
  fields: Record<string, unknown> | null
  onChange: (name: string, value: unknown) => void
  readOnly: boolean
  errorFor: (path: string) => string | undefined
}) {
  if (definitions.length === 0) return null
  return (
    <Panel title={title}>
      <Stack spacing={2.5}>
        {definitions.map((def) => (
          <div key={def.name}>
            <TypeField
              def={def}
              value={fields?.[def.name] ?? null}
              onChange={(value) => onChange(def.name, value)}
              readOnly={readOnly}
              error={errorFor(`fields.${def.name}`)}
            />
            {def.hindi && (
              <HindiField
                def={def}
                value={fields?.[`${def.name}Hi`] ?? null}
                onChange={(value) => onChange(`${def.name}Hi`, value)}
                error={errorFor(`fields.${def.name}Hi`)}
              />
            )}
          </div>
        ))}
      </Stack>
    </Panel>
  )
}

/** A field's Hindi: rich for a long text, as its English is; otherwise plain. */
function HindiField({
  def,
  value,
  onChange,
  error,
}: {
  def: FieldDefinition
  value: unknown
  onChange: (value: string | null) => void
  error?: string
}) {
  const text = typeof value === 'string' ? value : null
  return def.kind === 'longText' ? (
    <HindiRichText label={def.label} value={text} onChange={onChange} error={error} />
  ) : (
    <HindiText label={def.label} value={text} onChange={onChange} error={error} />
  )
}

function TypeField({
  def,
  value,
  onChange,
  readOnly,
  error,
}: {
  def: FieldDefinition
  value: unknown
  onChange: (value: unknown) => void
  readOnly: boolean
  error?: string
}) {
  const text = typeof value === 'string' ? value : null
  const common = { label: def.label, required: def.required, readOnly, error }
  switch (def.kind) {
    case 'longText':
      return <RichTextEditor {...common} value={text} onChange={onChange} />
    case 'integer':
      return (
        <IntegerInput
          {...common}
          value={typeof value === 'number' ? value : null}
          onChange={onChange}
        />
      )
    case 'dateTime':
      return <DateTimeInput {...common} value={text} onChange={onChange} />
    case 'enum':
      return (
        <TextField
          select
          fullWidth
          label={def.label}
          required={def.required}
          value={text ?? ''}
          onChange={(e) => onChange(e.target.value === '' ? null : e.target.value)}
          error={!!error}
          helperText={error}
          slotProps={{ input: { readOnly } }}
        >
          {!def.required && (
            <MenuItem value="">
              <em>None</em>
            </MenuItem>
          )}
          {(def.options ?? []).map((option) => (
            <MenuItem key={option} value={option}>
              {option}
            </MenuItem>
          ))}
        </TextField>
      )
    case 'url':
      return (
        <OptionalText
          {...common}
          type="url"
          value={text}
          onChange={onChange}
          helperText="https://…"
        />
      )
    case 'email':
      return <OptionalText {...common} type="email" value={text} onChange={onChange} />
    case 'colour':
      return (
        <OptionalText
          {...common}
          value={text}
          onChange={onChange}
          helperText="#RRGGBB"
          slotProps={{
            input: {
              readOnly,
              startAdornment: (
                <Box
                  aria-hidden
                  sx={{
                    width: 20,
                    height: 20,
                    mr: 1,
                    flexShrink: 0,
                    border: 1,
                    borderColor: 'divider',
                    bgcolor: text && /^#[0-9A-Fa-f]{6}$/.test(text) ? text : 'transparent',
                  }}
                />
              ),
            },
          }}
        />
      )
    default:
      return <OptionalText {...common} value={text} onChange={onChange} />
  }
}
