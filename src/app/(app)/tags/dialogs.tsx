'use client'

import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import DialogTitle from '@mui/material/DialogTitle'
import Link from '@mui/material/Link'
import Stack from '@mui/material/Stack'
import TextField from '@mui/material/TextField'
import Typography from '@mui/material/Typography'
import NextLink from 'next/link'
import { useState, type ReactNode } from 'react'
import { hindiLabel } from '@/components/editor/hindi'
import { ConfirmDialog, ErrorNotice, Loading, Notice } from '@/components/ui'
import { ContentStatusChip } from '@/app/(app)/content/status-chip'
import { ApiError } from '@/lib/api/client'
import { contentItemHref } from '@/lib/content-links'
import { notify } from '@/lib/notify'
import {
  GROUP_KEY,
  isUsed,
  suggestKey,
  suggestSlug,
  TAG_SLUG,
  usageFrom,
  type ManagedTag,
  type TagGroup,
  type TagUsage,
} from '@/lib/tags'
import {
  useCreateGroup,
  useCreateTag,
  useDeleteGroup,
  useDeleteTag,
  useRenameGroup,
  useRenameTag,
  useTagUsage,
} from './queries'

/**
 * A small form in a dialog. It can't be closed while its request runs, and
 * with something typed in, a click outside or Escape doesn't throw it away:
 * only Cancel does.
 */
function FormDialog({
  title,
  submitLabel,
  busy,
  changed,
  error,
  onSubmit,
  onClose,
  children,
}: {
  title: string
  submitLabel: string
  busy: boolean
  changed: boolean
  error: unknown
  onSubmit: () => void
  onClose: () => void
  children: ReactNode
}) {
  return (
    <Dialog open onClose={busy || changed ? undefined : onClose} maxWidth="sm" fullWidth>
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          onSubmit()
        }}
      >
        <DialogTitle>{title}</DialogTitle>
        <DialogContent>
          {error ? <ErrorNotice error={error} /> : null}
          <Stack spacing={2} sx={{ pt: 1 }}>
            {children}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" variant="contained" loading={busy}>
            {submitLabel}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  )
}

// cms-guide.md §11.3: tag and group names have Hindi; empty is "none".
function HindiName({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <TextField
      label={hindiLabel('Name')}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      helperText="Optional. The website shows the English name when there’s none."
      slotProps={{ htmlInput: { lang: 'hi', maxLength: 100 } }}
    />
  )
}

/** §10.2 POST /cms/tag-groups: the key is fixed once created (the website uses it). */
export function AddGroupDialog({ onClose }: { onClose: () => void }) {
  const create = useCreateGroup()
  const [name, setName] = useState('')
  // Follows the name until typed in by hand.
  const [typedKey, setTypedKey] = useState<string | null>(null)
  const key = typedKey ?? suggestKey(name)
  const [errors, setErrors] = useState<{ name?: string; key?: string }>({})

  function submit() {
    const found: typeof errors = {}
    if (!name.trim()) found.name = 'Required'
    if (!GROUP_KEY.test(key)) found.key = 'Lowercase letters and digits, words joined by _'
    setErrors(found)
    if (found.name || found.key) return
    create.mutate(
      { key, name: name.trim() },
      {
        onSuccess: (group) => {
          notify(`Tag group “${group.name}” added.`, 'success')
          onClose()
        },
      },
    )
  }

  return (
    <FormDialog
      title="Add a tag group"
      submitLabel="Add group"
      busy={create.isPending}
      changed={name.trim() !== '' || typedKey !== null}
      error={create.error}
      onSubmit={submit}
      onClose={onClose}
    >
      <TextField
        label="Name"
        required
        autoFocus
        value={name}
        onChange={(e) => setName(e.target.value)}
        error={!!errors.name}
        helperText={errors.name ?? 'Such as Person Recognition'}
        slotProps={{ htmlInput: { maxLength: 100 } }}
      />
      <TextField
        label="Key"
        required
        value={key}
        onChange={(e) => setTypedKey(e.target.value === '' ? null : e.target.value)}
        error={!!errors.key}
        helperText={`${errors.key ?? 'Filled in from the name. Lowercase letters and digits, words joined by _.'} The website uses it, so it can’t be changed after the group is created.`}
        slotProps={{
          htmlInput: { maxLength: 50, spellCheck: false, style: { fontFamily: 'monospace' } },
        }}
      />
    </FormDialog>
  )
}

/** §10.2 POST /cms/tag-groups/{id}/tags; §10.1 point 4: the slug is fixed once created. */
export function AddTagDialog({ group, onClose }: { group: TagGroup; onClose: () => void }) {
  const create = useCreateTag()
  const [name, setName] = useState('')
  const [nameHi, setNameHi] = useState('')
  const [typedSlug, setTypedSlug] = useState<string | null>(null)
  const slug = typedSlug ?? suggestSlug(name)
  const [errors, setErrors] = useState<{ name?: string; slug?: string }>({})

  function submit() {
    const found: typeof errors = {}
    if (!name.trim()) found.name = 'Required'
    if (!TAG_SLUG.test(slug)) found.slug = 'Lowercase letters, digits and hyphens'
    setErrors(found)
    if (found.name || found.slug) return
    create.mutate(
      { groupId: group.id, body: { name: name.trim(), nameHi: nameHi.trim() || null, slug } },
      {
        onSuccess: () => {
          notify(`Tag “${name.trim()}” added to ${group.name}.`, 'success')
          onClose()
        },
      },
    )
  }

  return (
    <FormDialog
      title={`Add a tag to ${group.name}`}
      submitLabel="Add tag"
      busy={create.isPending}
      changed={name.trim() !== '' || nameHi.trim() !== '' || typedSlug !== null}
      error={create.error}
      onSubmit={submit}
      onClose={onClose}
    >
      <TextField
        label="Name"
        required
        autoFocus
        value={name}
        onChange={(e) => setName(e.target.value)}
        error={!!errors.name}
        helperText={errors.name}
        slotProps={{ htmlInput: { maxLength: 100 } }}
      />
      <HindiName value={nameHi} onChange={setNameHi} />
      <TextField
        label="Slug"
        required
        value={slug}
        onChange={(e) => setTypedSlug(e.target.value === '' ? null : e.target.value)}
        error={!!errors.slug}
        helperText={`${errors.slug ?? 'Filled in from the name. Lowercase letters, digits and hyphens; no other tag may have it.'} The website and dynamic lists find the tag by its slug, so it can’t be changed after the tag is created.`}
        slotProps={{
          htmlInput: { maxLength: 200, spellCheck: false, style: { fontFamily: 'monospace' } },
        }}
      />
    </FormDialog>
  )
}

type RenameTarget =
  { kind: 'group'; group: TagGroup } | { kind: 'tag'; tag: ManagedTag; group: TagGroup }

/** §10.2 PATCH: the name (and its Hindi) only; the key or slug stays. */
export function RenameDialog({ target, onClose }: { target: RenameTarget; onClose: () => void }) {
  const renameGroup = useRenameGroup()
  const renameTag = useRenameTag()
  const current = target.kind === 'group' ? target.group : target.tag
  const mutation = target.kind === 'group' ? renameGroup : renameTag
  const [name, setName] = useState(current.name)
  const [nameHi, setNameHi] = useState(current.nameHi ?? '')
  const [error, setError] = useState<string | null>(null)

  function submit() {
    if (!name.trim()) {
      setError('Required')
      return
    }
    setError(null)
    mutation.mutate(
      { id: current.id, body: { name: name.trim(), nameHi: nameHi.trim() || null } },
      {
        onSuccess: () => {
          notify(`Renamed to “${name.trim()}”.`, 'success')
          onClose()
        },
      },
    )
  }

  return (
    <FormDialog
      title={
        target.kind === 'group'
          ? `Rename the group “${current.name}”`
          : `Rename the tag “${current.name}”`
      }
      submitLabel="Rename"
      busy={mutation.isPending}
      changed={name !== current.name || nameHi !== (current.nameHi ?? '')}
      error={mutation.error}
      onSubmit={submit}
      onClose={onClose}
    >
      <TextField
        label="Name"
        required
        autoFocus
        value={name}
        onChange={(e) => setName(e.target.value)}
        error={!!error}
        helperText={error}
        slotProps={{ htmlInput: { maxLength: 100 } }}
      />
      <HindiName value={nameHi} onChange={setNameHi} />
      <TextField
        label={target.kind === 'group' ? 'Key' : 'Slug'}
        value={target.kind === 'group' ? target.group.key : target.tag.slug}
        helperText={
          target.kind === 'group'
            ? 'The website uses the key, so it can’t be changed.'
            : 'The website and dynamic lists find the tag by its slug, so it can’t be changed.'
        }
        slotProps={{ input: { readOnly: true }, htmlInput: { style: { fontFamily: 'monospace' } } }}
      />
    </FormDialog>
  )
}

/**
 * §10.1 point 5: a tag can be deleted only when nothing uses it. The dialog
 * shows GET /usage; if the backend still refuses (someone tagged a page
 * meanwhile), its 409 and the usage it sends are shown.
 */
export function DeleteTagDialog({ tag, onClose }: { tag: ManagedTag; onClose: () => void }) {
  const usage = useTagUsage(tag.id)
  const remove = useDeleteTag()
  const refusedUsage =
    remove.error instanceof ApiError && remove.error.status === 409
      ? usageFrom(remove.error.body)
      : null
  const shown = refusedUsage ?? usage.data ?? null
  const used = shown ? isUsed(shown) : false

  return (
    <Dialog open onClose={remove.isPending ? undefined : onClose} maxWidth="sm" fullWidth>
      <DialogTitle>{`Delete the tag “${tag.name}”?`}</DialogTitle>
      <DialogContent>
        {remove.error ? <ErrorNotice error={remove.error} /> : null}
        {usage.error && !shown ? (
          <ErrorNotice error={usage.error} onRetry={() => void usage.refetch()} />
        ) : !shown ? (
          <Loading />
        ) : used ? (
          <>
            {!refusedUsage && (
              <Notice severity="warning">
                This tag is still used, so it can’t be deleted. Remove it from these pages and lists
                first.
              </Notice>
            )}
            <UsageList usage={shown} />
          </>
        ) : (
          <Typography>
            No page has this tag and no list uses it. Deleting it can’t be undone; deleted pages
            that had it lose it.
          </Typography>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={remove.isPending}>
          {used ? 'Close' : 'Cancel'}
        </Button>
        <Button
          variant="contained"
          color="error"
          disabled={!shown || used}
          loading={remove.isPending}
          onClick={() =>
            remove.mutate(tag.id, {
              onSuccess: () => {
                notify(`Tag “${tag.name}” deleted.`, 'success')
                onClose()
              },
            })
          }
        >
          Delete
        </Button>
      </DialogActions>
    </Dialog>
  )
}

function UsageList({ usage }: { usage: TagUsage }) {
  return (
    <Stack spacing={2}>
      {usage.pages.length > 0 && (
        <Box>
          <Typography variant="subtitle2">Pages with this tag ({usage.pages.length})</Typography>
          <Box component="ul" aria-label="Pages with this tag" sx={{ m: 0, pl: 2.5 }}>
            {usage.pages.map((p) => (
              <li key={p.id}>
                <Link component={NextLink} href={contentItemHref(p)} underline="hover">
                  {p.title}
                </Link>{' '}
                <ContentStatusChip status={p.status} />
              </li>
            ))}
          </Box>
        </Box>
      )}
      {usage.lists.length > 0 && (
        <Box>
          <Typography variant="subtitle2">
            Lists that pick pages by this tag ({usage.lists.length})
          </Typography>
          <Box component="ul" aria-label="Lists that use this tag" sx={{ m: 0, pl: 2.5 }}>
            {usage.lists.map((l) => (
              <li key={`${l.id}-${l.sectionTitle ?? ''}`}>
                <Link component={NextLink} href={contentItemHref(l)} underline="hover">
                  {l.title}
                </Link>
                {l.sectionTitle ? `: the section “${l.sectionTitle}”` : ''}{' '}
                <ContentStatusChip status={l.status} />
              </li>
            ))}
          </Box>
        </Box>
      )}
    </Stack>
  )
}

/** §10.1 point 5: only an empty group can be deleted; the backend's 409 says so otherwise. */
export function DeleteGroupDialog({ group, onClose }: { group: TagGroup; onClose: () => void }) {
  const remove = useDeleteGroup()
  return (
    <ConfirmDialog
      open
      title={`Delete the tag group “${group.name}”?`}
      confirmLabel="Delete"
      destructive
      busy={remove.isPending}
      onConfirm={() =>
        remove.mutate(group.id, {
          onSuccess: () => {
            notify(`Tag group “${group.name}” deleted.`, 'success')
            onClose()
          },
        })
      }
      onClose={onClose}
    >
      <Stack spacing={1}>
        {remove.error ? <ErrorNotice error={remove.error} /> : null}
        <Typography>It has no tags. Deleting it can’t be undone.</Typography>
      </Stack>
    </ConfirmDialog>
  )
}
