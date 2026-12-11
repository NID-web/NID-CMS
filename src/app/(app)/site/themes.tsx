'use client'

import AddOutlined from '@mui/icons-material/AddOutlined'
import DeleteOutlined from '@mui/icons-material/DeleteOutlined'
import EditOutlined from '@mui/icons-material/EditOutlined'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Chip from '@mui/material/Chip'
import IconButton from '@mui/material/IconButton'
import Paper from '@mui/material/Paper'
import Stack from '@mui/material/Stack'
import Switch from '@mui/material/Switch'
import Table from '@mui/material/Table'
import TableBody from '@mui/material/TableBody'
import TableCell from '@mui/material/TableCell'
import TableContainer from '@mui/material/TableContainer'
import TableHead from '@mui/material/TableHead'
import TableRow from '@mui/material/TableRow'
import Tooltip from '@mui/material/Tooltip'
import Typography from '@mui/material/Typography'
import { useState } from 'react'
import { mediaRefName } from '@/components/editor/MediaField'
import { ConfirmDialog, ErrorNotice, Loading, Panel } from '@/components/ui'
import { describeError } from '@/lib/errors'
import { notify } from '@/lib/notify'
import { COLOUR_KEYS, MOTIF_KEYS, withActive, type Theme } from '@/lib/themes'
import { useDeleteTheme, useSaveTheme, useThemes } from './queries'
import { ColourStrip, ThemeDialog } from './theme-dialog'

/**
 * §10.1 point 7: add, edit, delete, and switch each theme on or off. Any
 * number can be on; the website gets only those and decides how to use them.
 */
export function ThemesPanel() {
  const themes = useThemes()
  // null: closed; 'new': adding; a theme: editing it.
  const [editing, setEditing] = useState<Theme | 'new' | null>(null)
  const [deleting, setDeleting] = useState<Theme | null>(null)

  return (
    <Panel
      title="Themes"
      actions={
        <Button variant="outlined" startIcon={<AddOutlined />} onClick={() => setEditing('new')}>
          Add theme
        </Button>
      }
    >
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        Each theme has five colours and three motifs. The website gets the themes that are on and
        decides how to use them.
      </Typography>
      {themes.error && !themes.data ? (
        <ErrorNotice error={themes.error} onRetry={() => void themes.refetch()} />
      ) : !themes.data ? (
        <Loading />
      ) : (
        <TableContainer component={Paper} variant="outlined">
          <Table size="small" aria-label="Themes">
            <TableHead>
              <TableRow>
                <TableCell>Colours</TableCell>
                <TableCell>Name</TableCell>
                <TableCell>Motifs</TableCell>
                <TableCell>On</TableCell>
                <TableCell />
              </TableRow>
            </TableHead>
            <TableBody>
              {themes.data.map((theme) => (
                <ThemeRow
                  key={theme.id}
                  theme={theme}
                  onEdit={() => setEditing(theme)}
                  onDelete={() => setDeleting(theme)}
                />
              ))}
              {!themes.data.length && (
                <TableRow>
                  <TableCell colSpan={5} sx={{ py: 4, textAlign: 'center' }}>
                    <Typography color="text.secondary">No themes yet.</Typography>
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </TableContainer>
      )}
      {editing !== null && (
        <ThemeDialog theme={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />
      )}
      <DeleteThemeDialog theme={deleting} onClose={() => setDeleting(null)} />
    </Panel>
  )
}

function ThemeRow({
  theme,
  onEdit,
  onDelete,
}: {
  theme: Theme
  onEdit: () => void
  onDelete: () => void
}) {
  const save = useSaveTheme()
  const colours = COLOUR_KEYS.map((key) => theme[key])

  // PUT replaces the theme, so on/off sends the rest as it is.
  function toggle(isActive: boolean) {
    save.mutate(
      { id: theme.id, body: withActive(theme, isActive) },
      {
        onSuccess: () =>
          notify(
            isActive
              ? `“${theme.name}” is on: the website gets it.`
              : `“${theme.name}” is off: the website no longer gets it.`,
            'success',
          ),
        onError: (e) => notify(describeError(e) ?? 'The theme wasn’t changed.', 'error'),
      },
    )
  }

  return (
    <TableRow hover>
      <TableCell sx={{ width: 140 }}>
        <ColourStrip colours={colours} height={24} />
      </TableCell>
      <TableCell>
        <Typography sx={{ fontWeight: 500 }}>{theme.name}</Typography>
        {theme.description && (
          <Typography variant="body2" color="text.secondary">
            {theme.description}
          </Typography>
        )}
      </TableCell>
      <TableCell>
        <Stack direction="row" spacing={0.5} useFlexGap sx={{ flexWrap: 'wrap' }}>
          {MOTIF_KEYS.map((key) => {
            const motif = theme[key]
            return (
              <Chip
                key={key}
                size="small"
                variant="outlined"
                label={motif.image ? `Image: ${mediaRefName(motif.image)}` : (motif.name ?? '—')}
              />
            )
          })}
        </Stack>
      </TableCell>
      <TableCell>
        <Switch
          checked={theme.isActive}
          disabled={save.isPending}
          onChange={(e) => toggle(e.target.checked)}
          slotProps={{ input: { 'aria-label': `${theme.name} on` } }}
        />
      </TableCell>
      <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
        <Tooltip title={`Edit ${theme.name}`}>
          <IconButton size="small" aria-label={`Edit ${theme.name}`} onClick={onEdit}>
            <EditOutlined fontSize="small" />
          </IconButton>
        </Tooltip>
        <Tooltip title={`Delete ${theme.name}`}>
          <IconButton size="small" aria-label={`Delete ${theme.name}`} onClick={onDelete}>
            <DeleteOutlined fontSize="small" />
          </IconButton>
        </Tooltip>
      </TableCell>
    </TableRow>
  )
}

function DeleteThemeDialog({ theme, onClose }: { theme: Theme | null; onClose: () => void }) {
  const remove = useDeleteTheme()
  // Kept while the dialog animates out, so its title doesn't go blank first.
  const [shown, setShown] = useState(theme)
  if (theme && theme !== shown) {
    setShown(theme)
    remove.reset()
  }

  return (
    <ConfirmDialog
      open={theme !== null}
      title={`Delete the theme “${shown?.name ?? ''}”?`}
      confirmLabel="Delete"
      destructive
      busy={remove.isPending}
      onConfirm={() =>
        theme &&
        remove.mutate(theme.id, {
          onSuccess: () => {
            notify(`Theme “${theme.name}” deleted.`, 'success')
            onClose()
          },
        })
      }
      onClose={onClose}
    >
      <Stack spacing={1}>
        {remove.error && <ErrorNotice error={remove.error} />}
        <Box>
          This can’t be undone. Nothing else links to a theme
          {shown?.isActive ? ', and the website stops getting it at once.' : '.'}
        </Box>
      </Stack>
    </ConfirmDialog>
  )
}
