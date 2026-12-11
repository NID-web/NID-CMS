'use client'

import AddOutlined from '@mui/icons-material/AddOutlined'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import { createContext, useContext, useState, type ReactNode } from 'react'
import { OptionalText } from './inputs'
import { RichTextEditor } from './RichTextEditor'

// cms-access-and-workflow.md §6: "the edit form shows a Hindi box under each
// English text; each person changes only the language their role allows".
// The Hindi boxes read who may edit Hindi from here, so every panel needn't
// pass it down: `can.editHindi` (cms-guide.md §11.3), for display only.

interface HindiSettings {
  /** The user can't change Hindi (no `can.editHindi`). */
  readOnly: boolean
  /** Show empty Hindi boxes open: translating is all this user can do. */
  open: boolean
}

const HindiContext = createContext<HindiSettings>({ readOnly: true, open: false })

export function HindiProvider({ children, ...settings }: HindiSettings & { children: ReactNode }) {
  return <HindiContext value={settings}>{children}</HindiContext>
}

export const HINDI = 'हिन्दी'

/** "Title · हिन्दी": the Hindi box's name, so it never reads as the English. */
export const hindiLabel = (label: string) => `${label} · ${HINDI}`

/**
 * Open once it has text or someone opens it; until then a small "+ हिन्दी"
 * button, so a page without Hindi stays calm. Nothing at all when empty and
 * the user can't add Hindi.
 */
function Collapsible({
  label,
  value,
  children,
}: {
  label: string
  value: string | null
  children: ReactNode
}) {
  const settings = useContext(HindiContext)
  // From the text as loaded: clearing it while typing mustn't fold it away.
  const [opened, setOpened] = useState(() => value !== null && value !== '')
  const open = opened || settings.open
  if (open) {
    return <Box sx={{ mt: 1, pl: 1.5, borderLeft: 2, borderColor: 'divider' }}>{children}</Box>
  }
  if (settings.readOnly) return null
  return (
    <Button
      size="small"
      startIcon={<AddOutlined fontSize="small" />}
      aria-label={`${HINDI} for ${label}`}
      onClick={() => setOpened(true)}
      sx={{ mt: 0.5, px: 1, minWidth: 0, color: 'text.secondary', fontWeight: 400 }}
    >
      {HINDI}
    </Button>
  )
}

/** The Hindi of a plain text: empty is null, "no Hindi" (§11.1 point 1). */
export function HindiText({
  label,
  value,
  onChange,
  error,
  multiline,
  minRows,
  size,
}: {
  /** The English field's label. */
  label: string
  value: string | null
  onChange: (next: string | null) => void
  error?: string
  multiline?: boolean
  minRows?: number
  size?: 'small' | 'medium'
}) {
  const { readOnly } = useContext(HindiContext)
  return (
    <Collapsible label={label} value={value}>
      <OptionalText
        label={hindiLabel(label)}
        value={value}
        onChange={onChange}
        readOnly={readOnly}
        error={error}
        multiline={multiline}
        minRows={minRows}
        size={size}
        slotProps={{ htmlInput: { lang: 'hi' } }}
      />
    </Collapsible>
  )
}

/**
 * The Hindi of a long text: the same editor and format as its English
 * (CLAUDE.md: `<strong>`, `<em>`, lists, paragraphs split by a blank line).
 */
export function HindiRichText({
  label,
  value,
  onChange,
  error,
}: {
  label: string
  value: string | null
  onChange: (next: string | null) => void
  error?: string
}) {
  const { readOnly } = useContext(HindiContext)
  return (
    <Collapsible label={label} value={value}>
      <RichTextEditor
        label={hindiLabel(label)}
        value={value}
        onChange={onChange}
        readOnly={readOnly}
        error={error}
        lang="hi"
      />
    </Collapsible>
  )
}

/** An English input with its Hindi box under it, as one column of a row. */
export function WithHindi({ children }: { children: ReactNode }) {
  return <Box sx={{ flex: 1, minWidth: 0 }}>{children}</Box>
}
