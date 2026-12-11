'use client'

import Autocomplete from '@mui/material/Autocomplete'
import TextField from '@mui/material/TextField'
import { useState } from 'react'
import { useContentPicker } from '@/app/(app)/content/queries'
import type { ItemRef } from '@/lib/content-form'
import { useDebounced } from './useDebounced'

/**
 * Finds a page of one type by its title, for a link (GET /cms/content-picker,
 * cms-guide.md §7.1). Titles only: any CMS login may search them
 * (cms-permissions.md §5 rule 3). Picks one page; `exclude` hides the pages
 * already linked, so a list can't hold one twice (§7.4 "No duplicates").
 */
export function ContentPicker({
  type,
  label,
  value,
  onChange,
  exclude = [],
  required = false,
  error,
  size,
  readOnly = false,
}: {
  type: string | undefined
  label: string
  value: ItemRef | null
  onChange: (item: ItemRef | null) => void
  exclude?: readonly number[]
  required?: boolean
  error?: string
  size?: 'small' | 'medium'
  readOnly?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [input, setInput] = useState('')
  const search = useDebounced(input, 300)
  // While a page is chosen the box shows its title; that isn't a search.
  const query = value && input === value.title ? '' : search
  const picker = useContentPicker(type, query, open)
  const options = (picker.data ?? []).filter((o) => !exclude.includes(o.id) || o.id === value?.id)

  return (
    <Autocomplete
      open={open}
      onOpen={() => setOpen(true)}
      onClose={() => setOpen(false)}
      value={value}
      onChange={(_, next) => onChange(next)}
      inputValue={input}
      onInputChange={(_, next) => setInput(next)}
      options={options}
      // The backend searches; the list shows what it found.
      filterOptions={(o) => o}
      getOptionLabel={(o) => o.title}
      getOptionKey={(o) => o.id}
      isOptionEqualToValue={(a, b) => a.id === b.id}
      loading={picker.isFetching}
      noOptionsText={picker.isError ? 'Could not search. Try again.' : 'No pages found'}
      size={size}
      readOnly={readOnly}
      renderInput={(params) => (
        <TextField
          {...params}
          label={label}
          required={required}
          error={!!error}
          helperText={error}
        />
      )}
    />
  )
}
