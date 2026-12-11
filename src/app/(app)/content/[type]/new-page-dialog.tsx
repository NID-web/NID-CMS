'use client'

import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import DialogTitle from '@mui/material/DialogTitle'
import FormControl from '@mui/material/FormControl'
import FormControlLabel from '@mui/material/FormControlLabel'
import FormHelperText from '@mui/material/FormHelperText'
import FormLabel from '@mui/material/FormLabel'
import MenuItem from '@mui/material/MenuItem'
import Radio from '@mui/material/Radio'
import RadioGroup from '@mui/material/RadioGroup'
import Stack from '@mui/material/Stack'
import TextField from '@mui/material/TextField'
import { useQueryClient } from '@tanstack/react-query'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { ContentPicker } from '@/components/content/ContentPicker'
import { useDebounced } from '@/components/content/useDebounced'
import { useMe } from '@/components/session'
import { contentTypeHref } from '@/components/shell/nav'
import { Notice } from '@/components/ui'
import { ApiError, bodyMessage, cms } from '@/lib/api/client'
import { CONTENT_ITEMS_KEY, CONTENT_TYPES_KEY } from '@/lib/api/query-keys'
import {
  checkNewPage,
  createDepartments,
  hasNewPageErrors,
  placeCreateErrors,
  SLUG_MAX,
  TITLE_MAX,
  toCreateBody,
  type NewPageErrors,
} from '@/lib/content-actions'
import type { ItemRef } from '@/lib/content-form'
import { describeError } from '@/lib/errors'
import { notify } from '@/lib/notify'
import { useDepartments } from '../../departments/queries'
import { useSlugSuggestion } from '../queries'

const SUGGEST_DELAY_MS = 300

// cms-guide.md §8.2: the slug is fixed after creation.
const SLUG_IS_FIXED = 'It can’t be changed after the page is created.'

/**
 * "New page" (cms-guide.md §8.2): a draft, empty or copied from a page of
 * the same type, then straight into its editor. Mounted afresh each time it
 * opens.
 */
export function NewPageDialog({
  type,
  typeName,
  onClose,
}: {
  type: string
  typeName: string
  onClose: () => void
}) {
  const me = useMe()
  const router = useRouter()
  const queryClient = useQueryClient()
  const departments = useDepartments()
  const offered = createDepartments(me, departments.data ?? [])

  const [title, setTitle] = useState('')
  // The slug follows the suggestion until it is typed in by hand; emptied, it
  // follows again (derived, so a late suggestion never overwrites typing).
  const [typedSlug, setTypedSlug] = useState<string | null>(null)
  const [chosenDepartment, setChosenDepartment] = useState<number | ''>('')
  const [copy, setCopy] = useState(false)
  const [copyFrom, setCopyFrom] = useState<ItemRef | null>(null)
  const [errors, setErrors] = useState<NewPageErrors>({})
  const [creating, setCreating] = useState(false)

  const settledTitle = useDebounced(title, SUGGEST_DELAY_MS)
  const suggestion = useSlugSuggestion(typedSlug === null ? settledTitle : '')
  const suggested = title.trim() ? (suggestion.data?.slug ?? '') : ''
  const slug = typedSlug ?? suggested
  // The suggestion for an older title is still on screen: wait for this one.
  const suggesting =
    typedSlug === null && title.trim() !== '' && (settledTitle !== title || suggestion.isFetching)

  // One department to choose from is chosen already.
  const departmentId =
    chosenDepartment === '' && offered.length === 1 ? offered[0].id : chosenDepartment

  function close() {
    if (!creating) onClose()
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    const input = { title, slug, departmentId, copy, copyFromId: copyFrom?.id ?? null }
    const found = checkNewPage(input)
    setErrors(found)
    if (hasNewPageErrors(found)) return

    setCreating(true)
    try {
      const { data, error, response } = await cms.POST('/cms/content-items', {
        body: toCreateBody(type, input),
      })
      if (response.status === 201 && data) {
        queryClient.setQueryData([...CONTENT_ITEMS_KEY, 'item', data.id], data)
        void queryClient.invalidateQueries({ queryKey: [...CONTENT_ITEMS_KEY, 'list'] })
        void queryClient.invalidateQueries({ queryKey: CONTENT_TYPES_KEY, exact: true })
        notify('Draft created. It isn’t on the website until it’s published.', 'success')
        router.push(`${contentTypeHref(type)}/${data.id}`)
        return
      }
      if (response.status === 400) {
        setErrors(placeCreateErrors(error))
        return
      }
      throw new ApiError(response.status, bodyMessage(error) ?? response.statusText, error)
    } catch (e) {
      // A 403 (no create permission for that department) arrives here.
      const message = describeError(e)
      if (message) setErrors({ general: [message] })
    } finally {
      setCreating(false)
    }
  }

  return (
    <Dialog
      open
      // Once something is filled in, only Cancel throws it away.
      onClose={
        title.trim() || typedSlug !== null || chosenDepartment !== '' || copy ? undefined : close
      }
      maxWidth="sm"
      fullWidth
      aria-labelledby="new-page-title"
    >
      <form onSubmit={submit} noValidate>
        <DialogTitle id="new-page-title">New {typeName.toLowerCase()}</DialogTitle>
        <DialogContent>
          <Stack spacing={2.5} sx={{ pt: 1 }}>
            {errors.general && (
              <Notice severity="error" title="The page wasn’t created">
                <Box component="ul" sx={{ m: 0, pl: 2.5 }}>
                  {errors.general.map((m) => (
                    <li key={m}>{m}</li>
                  ))}
                </Box>
              </Notice>
            )}
            <TextField
              label="Title"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              required
              autoFocus
              autoComplete="off"
              error={!!errors.title}
              helperText={errors.title}
              slotProps={{ htmlInput: { maxLength: TITLE_MAX } }}
            />
            <TextField
              label="Slug"
              value={slug}
              onChange={(event) =>
                setTypedSlug(event.target.value === '' ? null : event.target.value)
              }
              required
              autoComplete="off"
              error={!!errors.slug}
              helperText={
                // Fixed for good, so that note stays even beside an error.
                `${errors.slug ?? 'The page’s address on the website, filled in from the title. Lowercase letters, digits and hyphens.'} ${SLUG_IS_FIXED}`
              }
              slotProps={{ htmlInput: { maxLength: SLUG_MAX, spellCheck: false } }}
            />
            <TextField
              select
              label="Department"
              value={departments.data ? departmentId : ''}
              onChange={(event) => setChosenDepartment(Number(event.target.value))}
              required
              error={!!errors.departmentId || (!!departments.data && offered.length === 0)}
              helperText={
                errors.departmentId ??
                (departments.error
                  ? describeError(departments.error)
                  : departments.data && offered.length === 0
                    ? 'You can’t create pages in any active department.'
                    : 'The department that owns the page: who may edit it follows from this.')
              }
            >
              {offered.map((d) => (
                <MenuItem key={d.id} value={d.id}>
                  {d.name}
                </MenuItem>
              ))}
            </TextField>
            <FormControl error={!!errors.copyFromId}>
              <FormLabel id="start-from">Start from</FormLabel>
              <RadioGroup
                aria-labelledby="start-from"
                value={copy ? 'copy' : 'empty'}
                onChange={(event) => setCopy(event.target.value === 'copy')}
              >
                <FormControlLabel value="empty" control={<Radio />} label="An empty page" />
                <FormControlLabel
                  value="copy"
                  control={<Radio />}
                  label="A copy of an existing page"
                />
              </RadioGroup>
              {copy && (
                <Box sx={{ mt: 1 }}>
                  <ContentPicker
                    type={type}
                    label={`${typeName} to copy`}
                    value={copyFrom}
                    onChange={setCopyFrom}
                    required
                    error={errors.copyFromId}
                  />
                  {/* §8.2: what a copy takes and leaves behind. */}
                  <FormHelperText error={false}>
                    Copies its summary, images, details, links, sections, facts, contacts, tags and
                    SEO. Not its title, slug, dates, featured, order or canonical URL, nor the links
                    kept on other pages.
                  </FormHelperText>
                </Box>
              )}
              {!copy && (
                <FormHelperText error={false}>
                  Only the title and department are filled in; add the rest in the editor.
                </FormHelperText>
              )}
            </FormControl>
            <FormHelperText error={false} sx={{ m: 0 }}>
              The new page starts as a draft: it isn’t on the website until it’s published.
            </FormHelperText>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={close} disabled={creating}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="contained"
            loading={creating}
            disabled={suggesting || (!!departments.data && offered.length === 0)}
          >
            Create draft
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  )
}
