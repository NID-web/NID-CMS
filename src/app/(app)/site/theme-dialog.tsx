'use client'

import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import DialogTitle from '@mui/material/DialogTitle'
import FormControlLabel from '@mui/material/FormControlLabel'
import FormLabel from '@mui/material/FormLabel'
import Stack from '@mui/material/Stack'
import Switch from '@mui/material/Switch'
import TextField from '@mui/material/TextField'
import ToggleButton from '@mui/material/ToggleButton'
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup'
import Typography from '@mui/material/Typography'
import { useState } from 'react'
import { MediaField } from '@/components/editor/MediaField'
import { ErrorNotice, Notice } from '@/components/ui'
import { ApiError } from '@/lib/api/client'
import { notify } from '@/lib/notify'
import { badRequestMessages } from '@/lib/save-errors'
import {
  checkTheme,
  COLOUR_KEYS,
  emptyThemeForm,
  hasThemeErrors,
  isColour,
  MOTIF_KEYS,
  pickerValue,
  saveTheme,
  themeForm,
  type ColourKey,
  type MotifKey,
  type MotifState,
  type Theme,
  type ThemeErrors,
  type ThemeForm,
} from '@/lib/themes'
import { useSaveTheme } from './queries'

/** The five colours side by side; one that isn't #RRGGBB yet shows striped. */
export function ColourStrip({ colours, height = 32 }: { colours: string[]; height?: number }) {
  return (
    <Stack
      direction="row"
      aria-hidden
      sx={{ border: 1, borderColor: 'divider', borderRadius: 1, overflow: 'hidden', height }}
    >
      {colours.map((colour, i) => (
        <Box
          key={i}
          sx={{
            flex: 1,
            bgcolor: isColour(colour) ? colour : undefined,
            backgroundImage: isColour(colour)
              ? undefined
              : 'repeating-linear-gradient(45deg, #eee 0 4px, #fff 4px 8px)',
          }}
        />
      ))}
    </Stack>
  )
}

// The backend's messages start with the field they're about ("colour1 must
// be…", "motif2: give either a name or an image"), so each goes under it.
const FIELD = /^(name|colour[1-5]|motif[1-3])\b[:\s]*/

/** Add or edit a theme (cms-guide.md §10.2 POST and PUT /cms/themes). Mounted afresh each time. */
export function ThemeDialog({ theme, onClose }: { theme: Theme | null; onClose: () => void }) {
  const save = useSaveTheme()
  const [initial] = useState<ThemeForm>(() => (theme ? themeForm(theme) : emptyThemeForm()))
  const [form, setForm] = useState<ThemeForm>(initial)
  const changed = JSON.stringify(form) !== JSON.stringify(initial)
  const [errors, setErrors] = useState<ThemeErrors>({})
  const [general, setGeneral] = useState<string[]>([])
  const update = (patch: Partial<ThemeForm>) => setForm((f) => ({ ...f, ...patch }))
  const setColour = (key: ColourKey, value: string) => {
    update({ colours: { ...form.colours, [key]: value } })
    setErrors(({ [key]: _gone, ...rest }) => rest)
  }
  const setMotif = (key: MotifKey, motif: MotifState) => {
    update({ motifs: { ...form.motifs, [key]: motif } })
    setErrors(({ [key]: _gone, ...rest }) => rest)
  }

  function submit(event: React.FormEvent) {
    event.preventDefault()
    const found = checkTheme(form)
    setErrors(found)
    setGeneral([])
    if (hasThemeErrors(found)) return
    save.mutate(
      { id: theme?.id ?? null, body: saveTheme(form) },
      {
        onSuccess: (saved) => {
          notify(theme ? `Theme “${saved.name}” saved.` : `Theme “${saved.name}” added.`, 'success')
          onClose()
        },
        onError: (error) => {
          if (!(error instanceof ApiError) || error.status !== 400) return
          // §10.2: a 400 lists the problems.
          const byField: ThemeErrors = {}
          const rest: string[] = []
          for (const message of badRequestMessages(error.body)) {
            const match = FIELD.exec(message)
            if (match) byField[match[1] as keyof ThemeErrors] = message
            else rest.push(message)
          }
          setErrors(byField)
          setGeneral(rest)
        },
      },
    )
  }

  const shownError = save.error instanceof ApiError && save.error.status === 400 ? null : save.error
  return (
    // With changes, a click outside or Escape doesn't throw them away: only Cancel does.
    <Dialog open onClose={save.isPending || changed ? undefined : onClose} maxWidth="md" fullWidth>
      <form onSubmit={submit} noValidate>
        <DialogTitle>{theme ? `Edit the theme “${theme.name}”` : 'Add a theme'}</DialogTitle>
        <DialogContent>
          {shownError && <ErrorNotice error={shownError} />}
          {general.length > 0 && (
            <Notice severity="error" title="The theme wasn’t saved">
              <Box component="ul" sx={{ m: 0, pl: 2.5 }}>
                {general.map((m) => (
                  <li key={m}>{m}</li>
                ))}
              </Box>
            </Notice>
          )}
          <Stack spacing={2.5} sx={{ pt: 1 }}>
            <TextField
              label="Name"
              required
              autoFocus={!theme}
              value={form.name}
              onChange={(e) => update({ name: e.target.value })}
              error={!!errors.name}
              helperText={errors.name}
              slotProps={{ htmlInput: { maxLength: 100 } }}
            />
            <TextField
              label="Description"
              multiline
              minRows={2}
              value={form.description}
              onChange={(e) => update({ description: e.target.value })}
              slotProps={{ htmlInput: { maxLength: 2000 } }}
            />
            <FormControlLabel
              control={
                <Switch
                  checked={form.isActive}
                  onChange={(e) => update({ isActive: e.target.checked })}
                />
              }
              label={
                form.isActive
                  ? 'On: the website gets this theme'
                  : 'Off: the website doesn’t get it'
              }
            />

            <Box role="group" aria-labelledby="theme-colours">
              <FormLabel id="theme-colours" sx={{ display: 'block', mb: 1 }}>
                Colours
              </FormLabel>
              <Box aria-label="Preview" sx={{ mb: 2 }}>
                <ColourStrip colours={COLOUR_KEYS.map((key) => form.colours[key])} height={40} />
              </Box>
              <Box
                sx={{
                  display: 'grid',
                  gap: 1.5,
                  gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, 1fr)', md: 'repeat(5, 1fr)' },
                }}
              >
                {COLOUR_KEYS.map((key, i) => (
                  <ColourInput
                    key={key}
                    label={`Colour ${i + 1}`}
                    value={form.colours[key]}
                    onChange={(value) => setColour(key, value)}
                    error={errors[key]}
                  />
                ))}
              </Box>
            </Box>

            <Box role="group" aria-labelledby="theme-motifs">
              <FormLabel id="theme-motifs" sx={{ display: 'block' }}>
                Motifs
              </FormLabel>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
                Each is the name of artwork in the website’s code (such as peacock) or an image from
                the media library.
              </Typography>
              <Stack spacing={2}>
                {MOTIF_KEYS.map((key, i) => (
                  <MotifInput
                    key={key}
                    label={`Motif ${i + 1}`}
                    value={form.motifs[key]}
                    onChange={(motif) => setMotif(key, motif)}
                    error={errors[key]}
                  />
                ))}
              </Stack>
            </Box>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose} disabled={save.isPending}>
            Cancel
          </Button>
          <Button type="submit" variant="contained" loading={save.isPending}>
            {theme ? 'Save' : 'Add theme'}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  )
}

/** #RRGGBB typed, or chosen with the browser's colour picker beside it. */
function ColourInput({
  label,
  value,
  onChange,
  error,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  error?: string
}) {
  return (
    <TextField
      label={label}
      size="small"
      value={value}
      onChange={(e) => onChange(e.target.value.trim())}
      error={!!error}
      helperText={error ?? '#RRGGBB'}
      slotProps={{
        htmlInput: { maxLength: 7, spellCheck: false, style: { fontFamily: 'monospace' } },
        input: {
          startAdornment: (
            <Box
              component="input"
              type="color"
              aria-label={`Pick ${label.toLowerCase()}`}
              value={pickerValue(value)}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                onChange(e.target.value.toUpperCase())
              }
              sx={{
                width: 28,
                height: 28,
                p: 0,
                mr: 1,
                flexShrink: 0,
                border: 1,
                borderColor: 'divider',
                borderRadius: 0.5,
                cursor: 'pointer',
                bgcolor: 'transparent',
              }}
            />
          ),
        },
      }}
    />
  )
}

function MotifInput({
  label,
  value,
  onChange,
  error,
}: {
  label: string
  value: MotifState
  onChange: (motif: MotifState) => void
  error?: string
}) {
  // Switching back and forth keeps what each side had.
  const [lastName, setLastName] = useState(value.kind === 'name' ? value.name : '')
  const [lastImage, setLastImage] = useState(value.kind === 'image' ? value.image : null)
  return (
    <Stack
      direction={{ xs: 'column', sm: 'row' }}
      spacing={2}
      sx={{ alignItems: { sm: 'flex-start' } }}
    >
      <ToggleButtonGroup
        exclusive
        size="small"
        aria-label={`${label}: name or image`}
        value={value.kind}
        onChange={(_, kind: MotifState['kind'] | null) => {
          if (kind === 'name') onChange({ kind, name: lastName })
          if (kind === 'image') onChange({ kind, image: lastImage })
        }}
        sx={{ flexShrink: 0, mt: { sm: 0.5 } }}
      >
        <ToggleButton value="name">Name</ToggleButton>
        <ToggleButton value="image">Image</ToggleButton>
      </ToggleButtonGroup>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        {value.kind === 'name' ? (
          <TextField
            label={label}
            size="small"
            fullWidth
            value={value.name}
            onChange={(e) => {
              setLastName(e.target.value)
              onChange({ kind: 'name', name: e.target.value })
            }}
            error={!!error}
            helperText={error ?? 'The artwork’s name in the website’s code, such as peacock'}
            slotProps={{ htmlInput: { maxLength: 100 } }}
          />
        ) : (
          <MediaField
            label={label}
            accept="images"
            value={value.image}
            onChange={(image) => {
              setLastImage(image)
              onChange({ kind: 'image', image })
            }}
            error={error}
          />
        )}
      </Box>
    </Stack>
  )
}
