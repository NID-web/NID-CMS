'use client'

import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import MenuItem from '@mui/material/MenuItem'
import Stack from '@mui/material/Stack'
import TextField from '@mui/material/TextField'
import Typography from '@mui/material/Typography'
import { useMemo, useState } from 'react'
import { HindiText, WithHindi } from '@/components/editor/hindi'
import { DragHandle, moved, RowActions } from '@/components/editor/inputs'
import { useDragSort } from '@/components/editor/useDragSort'
import { useLeaveGuard } from '@/components/editor/useLeaveGuard'
import { ErrorNotice, Loading, Notice, Panel } from '@/components/ui'
import { ApiError } from '@/lib/api/client'
import { newKey } from '@/lib/keys'
import { notify } from '@/lib/notify'
import { badRequestMessages } from '@/lib/save-errors'
import {
  checkContacts,
  contactRows,
  MAX_CONTACTS,
  sameContacts,
  saveContacts,
  type ContactDetail,
  type ContactRow,
} from '@/lib/site-settings'
import { useContactDetails, useSaveContacts } from './queries'

/** §10.2: the sitewide contacts, in order, saved as a whole list. */
export function ContactsPanel() {
  const contacts = useContactDetails()
  if (contacts.error) {
    return (
      <Panel title="Sitewide contacts">
        <ErrorNotice error={contacts.error} onRetry={() => void contacts.refetch()} />
      </Panel>
    )
  }
  if (!contacts.data) {
    return (
      <Panel title="Sitewide contacts">
        <Loading />
      </Panel>
    )
  }
  // A save puts the saved list in the cache: the editor starts again from it.
  return <ContactsEditor key={JSON.stringify(contacts.data)} loaded={contacts.data} />
}

function ContactsEditor({ loaded }: { loaded: ContactDetail[] }) {
  const save = useSaveContacts()
  const [initial] = useState(() => contactRows(loaded))
  const [rows, setRows] = useState(initial)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const changed = useMemo(() => !sameContacts(rows, initial), [rows, initial])
  const leaveDialog = useLeaveGuard(changed && !save.isPending)
  const sort = useDragSort('site-contacts', (from, to) => setRows((r) => moved(r, from, to)))
  const set = (key: string, patch: Partial<ContactRow>) =>
    setRows((list) => list.map((r) => (r.key === key ? { ...r, ...patch } : r)))

  function submit() {
    const found = checkContacts(rows)
    setErrors(found)
    if (Object.keys(found).length) return
    save.mutate(saveContacts(rows), {
      onSuccess: () => notify('Sitewide contacts saved. They’re live on the website.', 'success'),
    })
  }

  // §10.2 "Saves the whole list": a 400 lists the problems.
  const refused =
    save.error instanceof ApiError && save.error.status === 400
      ? badRequestMessages(save.error.body)
      : []

  return (
    <Panel
      title="Sitewide contacts"
      actions={
        <Stack direction="row" spacing={1}>
          <Button onClick={() => setRows(initial)} disabled={!changed || save.isPending}>
            Undo changes
          </Button>
          <Button variant="contained" onClick={submit} disabled={!changed} loading={save.isPending}>
            Save contacts
          </Button>
        </Stack>
      }
    >
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        The emails and phone numbers the website shows for NID as a whole, in this order. Phone
        numbers are shown as typed.
      </Typography>
      {refused.length > 0 ? (
        <Notice severity="error" title="The contacts weren’t saved">
          <Box component="ul" sx={{ m: 0, pl: 2.5 }}>
            {refused.map((m) => (
              <li key={m}>{m}</li>
            ))}
          </Box>
        </Notice>
      ) : (
        save.error && <ErrorNotice error={save.error} />
      )}
      <Stack spacing={2} role="list" aria-label="Sitewide contacts">
        {rows.length === 0 && <Typography color="text.secondary">No contacts.</Typography>}
        {rows.map((row, i) => (
          <Stack
            key={row.key}
            role="listitem"
            direction={{ xs: 'column', md: 'row' }}
            spacing={1.5}
            {...sort.rowProps(i)}
            sx={{
              alignItems: { md: 'flex-start' },
              outline: sort.over === i && sort.dragging !== i ? 2 : 0,
              outlineColor: 'primary.main',
              opacity: sort.dragging === i ? 0.5 : 1,
            }}
          >
            <Box data-sort-preview="" sx={{ pt: 1 }}>
              <DragHandle name={`contact ${i + 1}`} {...sort.handleProps(i)} />
            </Box>
            <WithHindi>
              <TextField
                label="Label"
                size="small"
                fullWidth
                required
                value={row.label}
                onChange={(e) => set(row.key, { label: e.target.value })}
                error={!!errors[`${i}.label`]}
                helperText={errors[`${i}.label`]}
              />
              <HindiText
                label="Label"
                size="small"
                value={row.labelHi}
                onChange={(labelHi) => set(row.key, { labelHi })}
              />
            </WithHindi>
            <TextField
              select
              label="Type"
              size="small"
              value={row.type}
              onChange={(e) => set(row.key, { type: e.target.value as ContactRow['type'] })}
              sx={{ minWidth: 120 }}
            >
              <MenuItem value="EMAIL">Email</MenuItem>
              <MenuItem value="PHONE">Phone</MenuItem>
            </TextField>
            <TextField
              label={row.type === 'EMAIL' ? 'Email address' : 'Phone number'}
              size="small"
              required
              value={row.value}
              onChange={(e) => set(row.key, { value: e.target.value })}
              error={!!errors[`${i}.value`]}
              helperText={errors[`${i}.value`]}
              sx={{ flex: 1 }}
            />
            <RowActions
              index={i}
              count={rows.length}
              name={`contact ${i + 1}`}
              onMove={(from, to) => setRows((r) => moved(r, from, to))}
              onRemove={() => setRows((list) => list.filter((r) => r.key !== row.key))}
            />
          </Stack>
        ))}
      </Stack>
      {rows.length < MAX_CONTACTS && (
        <Button
          size="small"
          variant="outlined"
          sx={{ mt: 2 }}
          onClick={() =>
            setRows((list) => [
              ...list,
              { key: newKey(), label: '', labelHi: null, type: 'EMAIL', value: '' },
            ])
          }
        >
          Add a contact
        </Button>
      )}
      {leaveDialog}
    </Panel>
  )
}
