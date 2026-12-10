'use client'

import CloseOutlined from '@mui/icons-material/CloseOutlined'
import DeleteOutlined from '@mui/icons-material/DeleteOutlined'
import OpenInNewOutlined from '@mui/icons-material/OpenInNewOutlined'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Divider from '@mui/material/Divider'
import IconButton from '@mui/material/IconButton'
import Link from '@mui/material/Link'
import List from '@mui/material/List'
import ListItem from '@mui/material/ListItem'
import ListItemText from '@mui/material/ListItemText'
import Paper from '@mui/material/Paper'
import Stack from '@mui/material/Stack'
import TextField from '@mui/material/TextField'
import Typography from '@mui/material/Typography'
import { useState } from 'react'
import { MediaThumb } from '@/components/media/MediaThumb'
import { Can, useMe } from '@/components/session'
import { ConfirmDialog, ErrorNotice, Loading, Notice } from '@/components/ui'
import { can } from '@/lib/access'
import { ApiError } from '@/lib/api/client'
import { STATUS_LABEL, type ContentStatus } from '@/lib/content-list'
import { formatDateTime } from '@/lib/dates'
import {
  ALT_TEXT_HELP,
  ALT_TEXT_VIDEO_HELP,
  changedFields,
  checkMediaFields,
  fieldsOf,
  formatBytes,
  mediaName,
  TITLE_DOCUMENT_HELP,
  TYPE_LABEL,
  USED_AS_LABEL,
  type MediaDetail,
  type MediaFieldErrors,
  type MediaFields,
  type MediaUsage,
} from '@/lib/media'
import { notify } from '@/lib/notify'
import { useDeleteMedia, useMedia, useUpdateMedia } from './queries'

// media-storage-implementation.md §7: GET /cms/media/:id for the file and
// where it's used, PATCH for its details, DELETE once nothing uses it.

/** One file: preview, facts, details to edit, where it's used, delete. Mounted per file. */
export function MediaDetailPanel({
  id,
  onClose,
  onDeleted,
}: {
  id: string
  onClose: () => void
  onDeleted: () => void
}) {
  const media = useMedia(id)

  return (
    <Paper variant="outlined" sx={{ p: 2 }}>
      <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 1 }}>
        <Typography variant="h6" component="h2">
          File details
        </Typography>
        <IconButton aria-label="Close details" onClick={onClose} edge="end">
          <CloseOutlined />
        </IconButton>
      </Stack>
      {media.error && !media.data ? (
        <ErrorNotice
          error={media.error}
          onRetry={
            media.error instanceof ApiError && media.error.status === 404
              ? undefined
              : () => media.refetch()
          }
        />
      ) : !media.data ? (
        <Loading />
      ) : (
        <Details media={media.data} onDeleted={onDeleted} />
      )}
    </Paper>
  )
}

function Details({ media, onDeleted }: { media: MediaDetail; onDeleted: () => void }) {
  const me = useMe()
  const canEdit = can(me, 'media.upload')
  const [fields, setFields] = useState<MediaFields>(() => fieldsOf(media))
  const [focal, setFocal] = useState(media.focal ?? null)
  const [errors, setErrors] = useState<MediaFieldErrors>({})
  const update = useUpdateMedia(media.id)
  const [deleting, setDeleting] = useState(false)

  const changes = changedFields(media, fields)
  const focalChanged =
    focal !== null && (focal.x !== (media.focal?.x ?? 0.5) || focal.y !== (media.focal?.y ?? 0.5))
  const dirty = Object.keys(changes).length > 0 || focalChanged

  const edit = (field: keyof MediaFields) => (event: React.ChangeEvent<HTMLInputElement>) => {
    const next = { ...fields, [field]: event.target.value }
    setFields(next)
    if (Object.keys(errors).length) setErrors(checkMediaFields(media.mediaType, next))
  }

  function save(event: React.FormEvent) {
    event.preventDefault()
    const found = checkMediaFields(media.mediaType, fields)
    setErrors(found)
    if (Object.keys(found).length || !dirty) return
    update.mutate(
      { ...changes, ...(focalChanged && focal && { focalX: focal.x, focalY: focal.y }) },
      {
        onSuccess: (saved) => {
          setFields(fieldsOf(saved))
          setFocal(saved.focal ?? null)
          notify('Details saved.', 'success')
        },
      },
    )
  }

  return (
    <Stack spacing={2}>
      <Preview
        media={media}
        focal={focal}
        onFocal={canEdit && media.mediaType === 'IMAGE' ? setFocal : undefined}
      />

      <Box
        component="dl"
        sx={{
          m: 0,
          display: 'grid',
          gridTemplateColumns: 'auto 1fr',
          columnGap: 2,
          rowGap: 0.5,
          '& dt': { color: 'text.secondary' },
          '& dd': { m: 0, minWidth: 0, overflowWrap: 'anywhere' },
        }}
      >
        <Typography component="dt" variant="body2">
          File
        </Typography>
        <Typography component="dd" variant="body2">
          {media.originalFilename}
        </Typography>
        <Typography component="dt" variant="body2">
          Type
        </Typography>
        <Typography component="dd" variant="body2">
          {TYPE_LABEL[media.mediaType]} ({media.mimeType})
        </Typography>
        <Typography component="dt" variant="body2">
          Size
        </Typography>
        <Typography component="dd" variant="body2">
          {formatBytes(media.fileSizeBytes)}
        </Typography>
        {media.width && media.height ? (
          <>
            <Typography component="dt" variant="body2">
              Dimensions
            </Typography>
            <Typography component="dd" variant="body2">
              {media.width} × {media.height} px
            </Typography>
          </>
        ) : null}
        <Typography component="dt" variant="body2">
          Uploaded
        </Typography>
        <Typography component="dd" variant="body2">
          {formatDateTime(media.createdAt)}
          {media.uploadedBy && ` by ${media.uploadedBy.name}`}
        </Typography>
      </Box>

      <Link
        href={media.url}
        target="_blank"
        rel="noopener"
        variant="body2"
        sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5 }}
      >
        Open the file <OpenInNewOutlined sx={{ fontSize: 16 }} />
      </Link>

      <Divider />

      {canEdit ? (
        <Box component="form" noValidate onSubmit={save}>
          <Stack spacing={2}>
            {update.error && <ErrorNotice error={update.error} />}
            {media.mediaType !== 'DOCUMENT' && (
              <TextField
                label="Alt text"
                required
                multiline
                size="small"
                value={fields.altText}
                onChange={edit('altText')}
                error={!!errors.altText}
                helperText={
                  errors.altText ??
                  (media.mediaType === 'IMAGE' ? ALT_TEXT_HELP : ALT_TEXT_VIDEO_HELP)
                }
              />
            )}
            <TextField
              label="Title"
              size="small"
              required={media.mediaType === 'DOCUMENT'}
              value={fields.title}
              onChange={edit('title')}
              error={!!errors.title}
              helperText={
                errors.title ?? (media.mediaType === 'DOCUMENT' ? TITLE_DOCUMENT_HELP : undefined)
              }
            />
            <TextField
              label="Caption"
              size="small"
              multiline
              value={fields.caption}
              onChange={edit('caption')}
            />
            <TextField
              label="Credit"
              size="small"
              value={fields.credit}
              onChange={edit('credit')}
            />
            <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end' }}>
              {dirty && (
                <Button
                  onClick={() => {
                    setFields(fieldsOf(media))
                    setFocal(media.focal ?? null)
                    setErrors({})
                  }}
                  disabled={update.isPending}
                >
                  Undo changes
                </Button>
              )}
              <Button
                type="submit"
                variant="contained"
                disabled={!dirty}
                loading={update.isPending}
              >
                Save details
              </Button>
            </Stack>
          </Stack>
        </Box>
      ) : (
        <ReadOnlyDetails media={media} />
      )}

      <Divider />

      <Box>
        <Typography variant="subtitle2" component="h3" sx={{ mb: 0.5 }}>
          Used on
        </Typography>
        <UsageList usages={media.usages} themes={media.themes} />
      </Box>

      <Can permission="media.delete">
        <Divider />
        <Box>
          <Button color="error" startIcon={<DeleteOutlined />} onClick={() => setDeleting(true)}>
            Delete file
          </Button>
        </Box>
        <DeleteDialog
          open={deleting}
          media={media}
          onClose={() => setDeleting(false)}
          onDeleted={() => {
            setDeleting(false)
            onDeleted()
          }}
        />
      </Can>
    </Stack>
  )
}

/**
 * The file itself. For an image the editor can click the main subject to set
 * the focal point the website crops around (media-storage-implementation.md
 * §2, default centre).
 */
function Preview({
  media,
  focal,
  onFocal,
}: {
  media: MediaDetail
  focal: { x: number; y: number } | null
  onFocal?: (focal: { x: number; y: number }) => void
}) {
  if (media.mediaType === 'VIDEO') {
    return (
      <Box
        component="video"
        src={media.url}
        controls
        preload="metadata"
        sx={{ width: '100%', maxHeight: 280, bgcolor: 'common.black' }}
      />
    )
  }
  if (media.mediaType === 'DOCUMENT') return <MediaThumb media={media} size={120} />
  const point = focal ?? { x: 0.5, y: 0.5 }
  return (
    <Box>
      <Box
        sx={{
          position: 'relative',
          lineHeight: 0,
          bgcolor: 'grey.100',
          cursor: onFocal ? 'crosshair' : 'default',
        }}
      >
        <Box
          component="img"
          src={media.url}
          alt={media.altText ?? ''}
          onClick={
            onFocal &&
            ((event: React.MouseEvent<HTMLImageElement>) => {
              const box = event.currentTarget.getBoundingClientRect()
              const round = (n: number) => Math.round(Math.min(1, Math.max(0, n)) * 100) / 100
              onFocal({
                x: round((event.clientX - box.left) / box.width),
                y: round((event.clientY - box.top) / box.height),
              })
            })
          }
          sx={{ width: '100%', maxHeight: 320, objectFit: 'contain' }}
        />
        {onFocal && (
          <Box
            aria-hidden
            sx={{
              position: 'absolute',
              left: `${point.x * 100}%`,
              top: `${point.y * 100}%`,
              width: 20,
              height: 20,
              ml: '-10px',
              mt: '-10px',
              borderRadius: '50%',
              border: 2,
              borderColor: 'common.white',
              boxShadow: '0 0 0 2px rgba(0,0,0,0.6)',
              pointerEvents: 'none',
            }}
          />
        )}
      </Box>
      {onFocal && (
        <Typography variant="caption" color="text.secondary">
          Click the main subject to set the focal point the website crops around
          {focal
            ? ` (now ${Math.round(point.x * 100)}% across, ${Math.round(point.y * 100)}% down).`
            : ' (now the centre).'}
        </Typography>
      )}
    </Box>
  )
}

function ReadOnlyDetails({ media }: { media: MediaDetail }) {
  const rows: [string, string | null | undefined][] = [
    ['Alt text', media.mediaType === 'DOCUMENT' ? undefined : media.altText],
    ['Title', media.title],
    ['Caption', media.caption],
    ['Credit', media.credit],
  ]
  return (
    <Stack spacing={1}>
      {rows
        .filter(([, value]) => value !== undefined)
        .map(([label, value]) => (
          <Box key={label}>
            <Typography variant="caption" color="text.secondary">
              {label}
            </Typography>
            <Typography variant="body2">{value || '—'}</Typography>
          </Box>
        ))}
      <Typography variant="caption" color="text.secondary">
        Editing these needs the “upload media” permission.
      </Typography>
    </Stack>
  )
}

function UsageList({
  usages,
  themes,
}: {
  usages: readonly MediaUsage[]
  themes: readonly { id: number; name: string }[]
}) {
  if (!usages.length && !themes.length) {
    return (
      <Typography variant="body2" color="text.secondary">
        Not used on any page.
      </Typography>
    )
  }
  return (
    <List dense disablePadding aria-label="Pages and themes using this file">
      {usages.map((usage, index) => (
        <ListItem key={`${usage.contentItemId}-${usage.usedAs}-${index}`} disableGutters>
          <ListItemText
            primary={usage.title}
            secondary={`${USED_AS_LABEL[usage.usedAs] ?? usage.usedAs} · ${statusLabel(usage.status)} · ${usage.slug}`}
          />
        </ListItem>
      ))}
      {themes.map((theme) => (
        <ListItem key={`theme-${theme.id}`} disableGutters>
          <ListItemText primary={theme.name} secondary="Theme motif" />
        </ListItem>
      ))}
    </List>
  )
}

const statusLabel = (status: string) => STATUS_LABEL[status as ContentStatus] ?? status

/** The 409's own lists, when the backend sent them (§7: `usages`, `themes`). */
function refusalLists(error: unknown) {
  if (!(error instanceof ApiError) || error.status !== 409) return null
  const body = error.body as
    { usages?: MediaUsage[]; themes?: { id: number; name: string }[] } | undefined
  if (!body || (!Array.isArray(body.usages) && !Array.isArray(body.themes))) return null
  return { usages: body.usages ?? [], themes: body.themes ?? [] }
}

function DeleteDialog({
  open,
  media,
  onClose,
  onDeleted,
}: {
  open: boolean
  media: MediaDetail
  onClose: () => void
  onDeleted: () => void
}) {
  const remove = useDeleteMedia()
  const used = media.usages.length + media.themes.length
  const refusal = refusalLists(remove.error)
  const name = mediaName(media)

  return (
    <ConfirmDialog
      open={open}
      title="Delete this file?"
      confirmLabel="Delete"
      destructive
      busy={remove.isPending}
      onClose={() => {
        remove.reset()
        onClose()
      }}
      onConfirm={() =>
        remove.mutate(media.id, {
          onSuccess: () => {
            notify(`“${name}” deleted.`, 'success')
            onDeleted()
          },
        })
      }
    >
      <Stack spacing={2}>
        {remove.error && <ErrorNotice error={remove.error} />}
        {refusal ? (
          <UsageList usages={refusal.usages} themes={refusal.themes} />
        ) : used ? (
          <>
            <Notice severity="warning">
              “{name}” is used in {used === 1 ? 'one place' : `${used} places`}. It can’t be deleted
              until it’s taken off them, unpublished pages included.
            </Notice>
            <UsageList usages={media.usages} themes={media.themes} />
          </>
        ) : (
          <Typography>
            “{name}” isn’t used on any page. It will no longer be offered in the library.
          </Typography>
        )}
      </Stack>
    </ConfirmDialog>
  )
}
