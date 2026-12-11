'use client'

import Button from '@mui/material/Button'
import MenuItem from '@mui/material/MenuItem'
import Stack from '@mui/material/Stack'
import TextField from '@mui/material/TextField'
import Typography from '@mui/material/Typography'
import { HindiText, WithHindi } from '@/components/editor/hindi'
import { moved, OptionalText, RequiredText, RowActions } from '@/components/editor/inputs'
import { Panel } from '@/components/ui'
import { newKey, type ContactRow, type FactRow } from '@/lib/content-form'

type ErrorFor = (path: string) => string | undefined

// cms-guide.md §7.4: at most 50 of each.
const MAX_ROWS = 50

/** Label and value pairs, such as Duration: 4 years. */
export function FactsPanel({
  facts,
  onChange,
  readOnly,
  errorFor,
}: {
  facts: FactRow[]
  onChange: (facts: FactRow[]) => void
  readOnly: boolean
  errorFor: ErrorFor
}) {
  const set = (key: string, patch: Partial<FactRow>) =>
    onChange(facts.map((f) => (f.key === key ? { ...f, ...patch } : f)))
  return (
    <Panel title="Facts">
      <Stack spacing={1.5} role="list" aria-label="Facts">
        {facts.length === 0 && <Empty />}
        {facts.map((fact, i) => (
          <Stack
            key={fact.key}
            role="listitem"
            direction={{ xs: 'column', sm: 'row' }}
            spacing={1.5}
            sx={{ alignItems: { sm: 'flex-start' } }}
          >
            <WithHindi>
              <RequiredText
                label="Label"
                size="small"
                value={fact.label}
                onChange={(label) => set(fact.key, { label })}
                readOnly={readOnly}
                error={errorFor(`facts[${i}].label`) ?? errorFor(`facts[${i}]`)}
              />
              <HindiText
                label="Label"
                size="small"
                value={fact.labelHi}
                onChange={(labelHi) => set(fact.key, { labelHi })}
                error={errorFor(`facts[${i}].labelHi`)}
              />
            </WithHindi>
            <WithHindi>
              <RequiredText
                label="Value"
                size="small"
                value={fact.value}
                onChange={(value) => set(fact.key, { value })}
                readOnly={readOnly}
                error={errorFor(`facts[${i}].value`)}
              />
              <HindiText
                label="Value"
                size="small"
                value={fact.valueHi}
                onChange={(valueHi) => set(fact.key, { valueHi })}
                error={errorFor(`facts[${i}].valueHi`)}
              />
            </WithHindi>
            {!readOnly && (
              <RowActions
                index={i}
                count={facts.length}
                name={`fact ${i + 1}`}
                onMove={(from, to) => onChange(moved(facts, from, to))}
                onRemove={() => onChange(facts.filter((f) => f.key !== fact.key))}
              />
            )}
          </Stack>
        ))}
      </Stack>
      {!readOnly && facts.length < MAX_ROWS && (
        <Button
          size="small"
          variant="outlined"
          sx={{ mt: 2 }}
          onClick={() =>
            onChange([
              ...facts,
              { key: newKey(), label: '', value: '', labelHi: null, valueHi: null },
            ])
          }
        >
          Add a fact
        </Button>
      )}
    </Panel>
  )
}

/** Emails and phone numbers, each with a label and, if it is someone's, their name. */
export function ContactsPanel({
  contacts,
  onChange,
  readOnly,
  errorFor,
}: {
  contacts: ContactRow[]
  onChange: (contacts: ContactRow[]) => void
  readOnly: boolean
  errorFor: ErrorFor
}) {
  const set = (key: string, patch: Partial<ContactRow>) =>
    onChange(contacts.map((c) => (c.key === key ? { ...c, ...patch } : c)))
  return (
    <Panel title="Contacts">
      <Stack spacing={2} role="list" aria-label="Contacts">
        {contacts.length === 0 && <Empty />}
        {contacts.map((contact, i) => (
          <Stack
            key={contact.key}
            role="listitem"
            direction={{ xs: 'column', md: 'row' }}
            spacing={1.5}
            sx={{ alignItems: { md: 'flex-start' } }}
          >
            <WithHindi>
              <RequiredText
                label="Label"
                size="small"
                value={contact.label}
                onChange={(label) => set(contact.key, { label })}
                readOnly={readOnly}
                error={errorFor(`contacts[${i}].label`) ?? errorFor(`contacts[${i}]`)}
              />
              <HindiText
                label="Label"
                size="small"
                value={contact.labelHi}
                onChange={(labelHi) => set(contact.key, { labelHi })}
                error={errorFor(`contacts[${i}].labelHi`)}
              />
            </WithHindi>
            <TextField
              select
              label="Type"
              size="small"
              value={contact.type}
              onChange={(e) => set(contact.key, { type: e.target.value as ContactRow['type'] })}
              slotProps={{ input: { readOnly } }}
              sx={{ minWidth: 110 }}
            >
              <MenuItem value="EMAIL">Email</MenuItem>
              <MenuItem value="PHONE">Phone</MenuItem>
            </TextField>
            <WithHindi>
              <RequiredText
                label={contact.type === 'EMAIL' ? 'Email' : 'Phone'}
                size="small"
                value={contact.value}
                onChange={(value) => set(contact.key, { value })}
                readOnly={readOnly}
                error={errorFor(`contacts[${i}].value`)}
              />
            </WithHindi>
            <WithHindi>
              <OptionalText
                label="Person"
                size="small"
                value={contact.personName}
                onChange={(personName) => set(contact.key, { personName })}
                readOnly={readOnly}
                error={errorFor(`contacts[${i}].personName`)}
              />
              <HindiText
                label="Person"
                size="small"
                value={contact.personNameHi}
                onChange={(personNameHi) => set(contact.key, { personNameHi })}
                error={errorFor(`contacts[${i}].personNameHi`)}
              />
            </WithHindi>
            {!readOnly && (
              <RowActions
                index={i}
                count={contacts.length}
                name={`contact ${i + 1}`}
                onMove={(from, to) => onChange(moved(contacts, from, to))}
                onRemove={() => onChange(contacts.filter((c) => c.key !== contact.key))}
              />
            )}
          </Stack>
        ))}
      </Stack>
      {!readOnly && contacts.length < MAX_ROWS && (
        <Button
          size="small"
          variant="outlined"
          sx={{ mt: 2 }}
          onClick={() =>
            onChange([
              ...contacts,
              {
                key: newKey(),
                label: '',
                type: 'EMAIL',
                value: '',
                personName: null,
                labelHi: null,
                personNameHi: null,
              },
            ])
          }
        >
          Add a contact
        </Button>
      )}
    </Panel>
  )
}

function Empty() {
  return (
    <Typography variant="body2" color="text.secondary">
      None
    </Typography>
  )
}
