'use client'

import Box from '@mui/material/Box'
import MenuItem from '@mui/material/MenuItem'
import Stack from '@mui/material/Stack'
import TextField from '@mui/material/TextField'
import { useState } from 'react'
import { useContentTypes } from '@/app/(app)/content/queries'
import type { ItemRef } from '@/lib/content-form'
import { ContentPicker } from './ContentPicker'

/**
 * A page of any type: the type, then a title. GET /cms/content-picker
 * searches one type at a time (cms-guide.md §7.1), and a LINK block, a page
 * card or a hand-picked list may point at any type (§7.4). The types offered
 * are the ones this user works on (GET /cms/content-types), plus the chosen
 * page's own.
 */
export function AnyPagePicker({
  label,
  value,
  onChange,
  defaultType,
  exclude,
  error,
  readOnly = false,
  clearOnPick = false,
}: {
  label: string
  value: ItemRef | null
  onChange: (item: ItemRef | null) => void
  /** The type offered first when nothing is chosen yet. */
  defaultType?: string
  exclude?: readonly number[]
  error?: string
  readOnly?: boolean
  /** For adding to a list: the box starts empty again after each pick, on the same type. */
  clearOnPick?: boolean
}) {
  const types = useContentTypes()
  const options = (types.data ?? []).map((t) => ({ key: t.key, name: t.displayName }))
  const [round, setRound] = useState(0)
  const [type, setType] = useState(
    () => value?.contentTypeKey ?? defaultType ?? options[0]?.key ?? '',
  )
  // The type list may still be loading, or not hold the chosen page's type.
  const shownType = type || options[0]?.key || ''
  if (shownType && !options.some((o) => o.key === shownType))
    options.push({ key: shownType, name: shownType })

  return (
    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ alignItems: 'flex-start' }}>
      <TextField
        select
        size="small"
        label="Type"
        value={shownType}
        onChange={(e) => {
          setType(e.target.value)
          // The page shown belongs to the old type; keeping it unseen would save it.
          if (value) onChange(null)
        }}
        slotProps={{ input: { readOnly } }}
        sx={{ minWidth: 180 }}
      >
        {options.map((o) => (
          <MenuItem key={o.key} value={o.key}>
            {o.name}
          </MenuItem>
        ))}
      </TextField>
      <Box sx={{ flex: 1, minWidth: 0, width: '100%' }}>
        <ContentPicker
          // A new type starts a new search.
          key={`${shownType}-${round}`}
          type={shownType || undefined}
          label={label}
          value={value && value.contentTypeKey === shownType ? value : null}
          onChange={(item) => {
            onChange(item)
            if (clearOnPick && item) setRound((r) => r + 1)
          }}
          exclude={exclude}
          error={error}
          size="small"
          readOnly={readOnly}
        />
      </Box>
    </Stack>
  )
}
