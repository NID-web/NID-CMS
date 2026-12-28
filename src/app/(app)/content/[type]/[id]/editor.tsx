'use client'

import ArrowBackOutlined from '@mui/icons-material/ArrowBackOutlined'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import FormControlLabel from '@mui/material/FormControlLabel'
import FormHelperText from '@mui/material/FormHelperText'
import Grid from '@mui/material/Grid'
import MenuItem from '@mui/material/MenuItem'
import Stack from '@mui/material/Stack'
import Switch from '@mui/material/Switch'
import TextField from '@mui/material/TextField'
import { useQueryClient } from '@tanstack/react-query'
import NextLink from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import { useMe } from '@/components/session'
import { contentTypeHref } from '@/components/shell/nav'
import { HindiProvider, HindiText } from '@/components/editor/hindi'
import { DateTimeInput, IntegerInput, OptionalText, RequiredText } from '@/components/editor/inputs'
import { MediaField } from '@/components/editor/MediaField'
import { PositionSavedProvider } from '@/components/media/PositionDialog'
import { useLeaveGuard } from '@/components/editor/useLeaveGuard'
import { ConfirmDialog, Notice, PageHeader, Panel } from '@/components/ui'
import { can } from '@/lib/access'
import { ApiError, cms, unwrap } from '@/lib/api/client'
import { CONTENT_ITEMS_KEY, CONTENT_TYPES_KEY } from '@/lib/api/query-keys'
import {
  changedLanguages,
  needsApproval,
  pendingMode,
  proposedItem,
  saveWaits,
  SENT_FOR_APPROVAL,
} from '@/lib/approvals'
import {
  emptyFields,
  isChanged,
  summaryHelp,
  summaryLabel,
  toEditorState,
  toSaveBody,
  type EditorState,
  type FormDefinition,
  type Item,
  withMediaFocal,
} from '@/lib/content-form'
import { formatDateTime } from '@/lib/dates'
import { slotFor, type Focal } from '@/lib/image-frames'
import { conflictMessage, publishMessages } from '@/lib/content-actions'
import { describeError } from '@/lib/errors'
import { notify } from '@/lib/notify'
import {
  badRequestMessages,
  checkEditorState,
  fieldMessage,
  hasErrors,
  NO_ERRORS,
  placeErrors,
  shownPaths,
  type SaveErrors,
} from '@/lib/save-errors'
import { sectionWarnings } from '@/lib/sections'
import { useAfterChange } from '../../../approvals/queries'
import { useDepartments } from '../../../departments/queries'
import { featuredRefusal, useContentTypes, useTagGroups } from '../../queries'
import { ContentStatusChip } from '../../status-chip'
import { PendingBanner, RejectionBanner } from './approval-banners'
import { HeroPanel } from './hero'
import { LinksPanel } from './links'
import { ContactsPanel, FactsPanel } from './lists'
import { SectionsPanel } from './sections'
import { StatusActions, type ActionRefusal } from './status-actions'
import { SeoPanel, TagsPanel } from './tags-seo'
import { TypeFieldsPanel } from './type-fields'
import { VersionsButton } from './versions'

/**
 * The edit screen of one page (cms-guide.md §7): every part in one form, one
 * Save that sends the whole page. Mounted afresh for each version of the page
 * (the screen keys it on `updatedAt`), so after a save or a reload the form
 * starts from what the backend now has.
 *
 * With a change waiting for approval (cms-guide.md §9), the sender's form
 * starts from what they sent (`proposed`), and anyone else's is read-only.
 */
export function ItemEditor({
  item,
  proposed,
  form,
  typeName,
  onReload,
}: {
  item: Item
  /** The sender's waiting change, as a page: the form starts from it. */
  proposed?: Item
  form: FormDefinition
  typeName: string
  onReload: () => void
}) {
  const me = useMe()
  const queryClient = useQueryClient()
  const afterChange = useAfterChange()
  const [initial, setInitial] = useState(() => toEditorState(proposed ?? item, form))
  const [state, setState] = useState(initial)
  const [errors, setErrors] = useState<SaveErrors>(NO_ERRORS)
  const [conflict, setConflict] = useState<string | null>(null)
  // Whether `errors` came from a refused publish (§8.3) rather than a save.
  const [errorsFrom, setErrorsFrom] = useState<'save' | 'publish'>('save')
  // Bumped to take the editor to the first marked field once it's on screen.
  const [jump, setJump] = useState(0)
  const [saving, setSaving] = useState(false)
  // The editor rules' questions before a save (lib/sections.ts), while asked.
  const [asking, setAsking] = useState<string[] | null>(null)
  const [loadingRejected, setLoadingRejected] = useState(false)

  // §6 `can`, for display only: the backend checks the save (CLAUDE.md).
  // §11.1 point 4: `edit` is the English and the page itself (structure,
  // images, links, dates, tags); `editHindi` is the Hindi text only.
  // §9.1 point 4: someone else's waiting change locks the page for everyone.
  const locked = pendingMode(item) === 'locked'
  const readOnly = !item.can.edit || locked
  const hindiReadOnly = !item.can.editHindi || locked
  const canSave = !readOnly || !hindiReadOnly

  const changed = useMemo(() => isChanged(state, initial), [state, initial])
  // §9.2, cms-access-and-workflow.md §5.1: one button, which says what it
  // does; §11.1 point 5: it depends on the languages the edit changes.
  const languages = useMemo(() => changedLanguages(state, initial), [state, initial])
  const saveLabel = saveWaits(item, languages) ? 'Send for approval' : 'Save'
  const warnings = useMemo(
    () => sectionWarnings(state.sections, initial.sections, item.slug),
    [state.sections, initial.sections, item.slug],
  )
  const leaveDialog = useLeaveGuard(changed && !saving)

  // cms-permissions.md §5 rule 2: moving a page to another department needs
  // edit on this type for all departments.
  const canMove =
    !readOnly &&
    !!me &&
    (me.isSuperAdmin || (me.allDepartments && can(me, `content.${item.contentType.key}.edit`)))
  const departments = useDepartments()
  const tagGroups = useTagGroups()
  const types = useContentTypes()

  const update = (patch: Partial<EditorState>) => setState((s) => ({ ...s, ...patch }))
  // A photo's position is saved on the file, at once (PositionDialog). Applied
  // to the page as loaded too, so it is no unsaved change and the page's own
  // unsaved changes stay.
  const positionSaved = (mediaId: string, focal: Focal) => {
    setInitial((s) => withMediaFocal(s, mediaId, focal))
    setState((s) => withMediaFocal(s, mediaId, focal))
  }
  const typeKey = item.contentType.key
  const errorFor = (path: string) => {
    const messages = errors.byPath[path]
    return messages?.length ? messages.map(fieldMessage).join(' ') : undefined
  }

  useEffect(() => {
    if (jump) goToFirstError()
  }, [jump])

  // §8.3: a page that isn't complete can't be published; the 400 lists what's
  // missing, put under its fields as a save's would be.
  function refused(refusal: ActionRefusal | null) {
    setConflict(null)
    setErrors(NO_ERRORS)
    if (!refusal) return
    if (refusal.kind === 'message') {
      setConflict(refusal.message)
      window.scrollTo({ top: 0, behavior: 'smooth' })
      return
    }
    setErrorsFrom('publish')
    setErrors(placeErrors(publishMessages(refusal.body, form), shownPaths(state, form)))
    setJump((n) => n + 1)
  }

  async function save(confirmed = false) {
    setConflict(null)
    setErrorsFrom('save')
    const checked = checkEditorState(state, form, initial)
    setErrors(checked)
    if (hasErrors(checked)) {
      window.scrollTo({ top: 0, behavior: 'smooth' })
      return
    }
    // CLAUDE.md: at most 3 featured news items on the site. Checked when a
    // live page becomes featured; a featured draft is checked at publish.
    if (state.isFeatured && !initial.isFeatured && item.status === 'PUBLISHED') {
      const refusal = await featuredRefusal(item, typeName).catch(() => null)
      if (refusal) {
        setErrors({ byPath: { isFeatured: [refusal] }, general: [] })
        window.scrollTo({ top: 0, behavior: 'smooth' })
        return
      }
    }
    // The rules the backend doesn't check (docs/PHASE2-NOTES.md §4 item 22)
    // are asked about, not enforced: the editor may know better.
    const questions = [...new Set(warnings.filter((w) => w.confirm).map((w) => w.message))]
    if (!confirmed && questions.length) {
      setAsking(questions)
      return
    }
    setAsking(null)
    setSaving(true)
    try {
      const { data, error, response } = await cms.PUT('/cms/content-items/{id}', {
        params: { path: { id: item.id } },
        body: toSaveBody(state, form, item),
      })
      if (response.status === 200 && data) {
        queryClient.setQueryData([...CONTENT_ITEMS_KEY, 'item', item.id], data)
        void queryClient.invalidateQueries({ queryKey: [...CONTENT_ITEMS_KEY, 'list'] })
        void queryClient.invalidateQueries({ queryKey: CONTENT_TYPES_KEY, exact: true })
        notify('Saved.', 'success')
        return
      }
      if (response.status === 202) {
        // §9.2: the page is live and this user can't publish directly. The
        // page reloads with the pending change, and the form with what was sent.
        notify(SENT_FOR_APPROVAL.EDIT, 'success')
        await afterChange(item.id)
        return
      }
      if (response.status === 400) {
        setErrors(placeErrors(badRequestMessages(error), shownPaths(state, form)))
      } else if (response.status === 409) {
        setConflict(conflictMessage(error))
      } else {
        throw new ApiError(
          response.status,
          badRequestMessages(error).join(' ') || response.statusText,
          error,
        )
      }
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch (e) {
      const message = describeError(e)
      if (message) setErrors({ byPath: {}, general: [message] })
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } finally {
      setSaving(false)
    }
  }

  /**
   * §9.3: a rejected change goes back to its sender, "who can change it and
   * send again". Puts what they sent into the form, over the live page, so
   * the Save sends it once they've changed what the comment asks.
   */
  async function startFromRejected() {
    const rejection = item.lastRejection
    if (!rejection) return
    setLoadingRejected(true)
    try {
      const change = await unwrap(
        cms.GET('/cms/approvals/{id}', { params: { path: { id: rejection.changeId } } }),
      )
      if (!change.proposed) {
        notify('That change has no content to start from.', 'info')
        return
      }
      const page = proposedItem(item, change.proposed, {
        form,
        refs: change.refs,
        tagGroups: tagGroups.data,
        departments: departments.data,
        typeName: (key) => types.data?.find((t) => t.key === key)?.displayName,
      })
      setState(toEditorState(page, form))
      setErrors(NO_ERRORS)
      notify('What you sent is back in the form. Change it, then send it for approval.', 'info')
    } catch (e) {
      const message = describeError(e)
      if (message) notify(message, 'error')
    } finally {
      setLoadingRejected(false)
    }
  }

  const departmentOptions = (departments.data ?? []).filter(
    (d) => d.isActive || d.id === state.departmentId,
  )

  return (
    <>
      <PageHeader
        title={item.title}
        subtitle={
          <Stack
            component="span"
            direction="row"
            spacing={1}
            sx={{ alignItems: 'center', flexWrap: 'wrap' }}
            useFlexGap
          >
            <ContentStatusChip status={item.status} />
            <span>{publishedLine(item)}</span>
            <span>
              {typeName} · {item.updatedBy ? `Saved by ${item.updatedBy.name}, ` : 'Saved '}
              {formatDateTime(item.updatedAt)}
            </span>
            {/* §6: who and when, both ends. */}
            <span>
              {item.createdBy ? `Created by ${item.createdBy.name}, ` : 'Created '}
              {formatDateTime(item.createdAt)}
            </span>
          </Stack>
        }
        actions={
          <>
            <Button
              component={NextLink}
              href={contentTypeHref(item.contentType.key)}
              startIcon={<ArrowBackOutlined />}
            >
              Back to the list
            </Button>
            <VersionsButton
              item={item}
              form={form}
              restoreBlockedBy={
                changed || saving
                  ? 'Save or undo your changes first: restoring replaces the whole form.'
                  : locked
                    ? 'A change to this page is waiting for approval.'
                    : null
              }
            />
            <StatusActions
              item={item}
              typeName={typeName}
              blockedBy={
                changed || saving
                  ? 'Save or undo your changes first: this acts on the page as saved.'
                  : null
              }
              onRefused={refused}
            />
            {canSave && (
              <Button
                variant="contained"
                onClick={() => save()}
                disabled={!changed}
                loading={saving}
              >
                {saveLabel}
              </Button>
            )}
          </>
        }
      />

      {item.pendingChange && <PendingBanner item={item} />}
      {item.lastRejection && !item.pendingChange && (
        <RejectionBanner
          rejection={item.lastRejection}
          onStartFrom={canSave ? () => void startFromRejected() : undefined}
          busy={loadingRejected}
        />
      )}
      {!canSave && !locked && <Notice>You can view this page but not change it.</Notice>}
      {needsApproval(item) && canSave && !item.pendingChange && (
        <Notice>
          {readOnly && item.can.approveHindi
            ? 'This page is on the website and approval is on. You can approve Hindi, so your Hindi changes go live at once.'
            : item.can.approveHindi
              ? 'This page is on the website and approval is on: changes to the English or the page are sent for approval and go live once an approver approves them. Changes to the Hindi text alone go live at once, since you can approve Hindi.'
              : 'This page is on the website and approval is on: your changes are sent for approval and go live once an approver approves them.'}
        </Notice>
      )}
      {readOnly && !hindiReadOnly && (
        <Notice>
          You can change this page’s Hindi text only. The English, images, links, dates and tags are
          shown read-only.
        </Notice>
      )}
      {!readOnly && hindiReadOnly && item.hindi.hasTranslation && (
        <Notice>You can change the English only. The Hindi text is shown read-only.</Notice>
      )}
      {conflict && (
        <Notice
          severity="error"
          action={
            <Button color="inherit" size="small" onClick={onReload}>
              Reload
            </Button>
          }
        >
          {conflict}
        </Notice>
      )}
      {errors.general.length > 0 && (
        <Notice
          severity="error"
          title={
            errorsFrom === 'publish' ? 'The page can’t be published yet' : 'The page wasn’t saved'
          }
        >
          <Box component="ul" sx={{ m: 0, pl: 2.5 }}>
            {errors.general.map((m) => (
              <li key={m}>{m}</li>
            ))}
          </Box>
        </Notice>
      )}
      {Object.keys(errors.byPath).length > 0 && errors.general.length === 0 && (
        <Notice severity="error">
          {errorsFrom === 'publish'
            ? 'The page can’t be published yet. Fill in the fields marked below, save, then publish.'
            : 'The page wasn’t saved. Check the fields marked below.'}
        </Notice>
      )}

      <PositionSavedProvider value={positionSaved}>
        <HindiProvider readOnly={hindiReadOnly} open={readOnly && !hindiReadOnly}>
          <Panel title="Page">
            <Grid container spacing={2.5}>
              <Grid size={12}>
                <RequiredText
                  label="Title"
                  value={state.title}
                  onChange={(title) => update({ title })}
                  readOnly={readOnly}
                  error={errorFor('title')}
                />
                <HindiText
                  label="Title"
                  value={state.titleHi}
                  onChange={(titleHi) => update({ titleHi })}
                  error={errorFor('titleHi')}
                />
              </Grid>
              <Grid size={12}>
                <TextField
                  label="Slug"
                  value={item.slug}
                  fullWidth
                  helperText="The page’s address on the website. It can’t be changed yet."
                  slotProps={{ input: { readOnly: true } }}
                />
              </Grid>
              <Grid size={12}>
                <OptionalText
                  label={summaryLabel(typeKey)}
                  helperText={summaryHelp(typeKey)}
                  value={state.summary}
                  onChange={(summary) => update({ summary })}
                  multiline
                  minRows={2}
                  readOnly={readOnly}
                  error={errorFor('summary')}
                />
                <HindiText
                  label={summaryLabel(typeKey)}
                  value={state.summaryHi}
                  onChange={(summaryHi) => update({ summaryHi })}
                  error={errorFor('summaryHi')}
                  multiline
                  minRows={2}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <DateTimeInput
                  label="Published"
                  value={state.publishedAt}
                  onChange={(publishedAt) => update({ publishedAt })}
                  readOnly={readOnly}
                  error={errorFor('publishedAt')}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <DateTimeInput
                  label="Expires"
                  value={state.expiryAt}
                  onChange={(expiryAt) => update({ expiryAt })}
                  readOnly={readOnly}
                  error={errorFor('expiryAt')}
                  helperText="Optional. After the published date."
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                {canMove ? (
                  <TextField
                    select
                    fullWidth
                    required
                    label="Department"
                    value={state.departmentId ?? ''}
                    onChange={(e) => update({ departmentId: Number(e.target.value) })}
                    error={!!errorFor('departmentId')}
                    helperText={errorFor('departmentId')}
                  >
                    {departmentOptions.map((d) => (
                      <MenuItem key={d.id} value={d.id}>
                        {d.name}
                      </MenuItem>
                    ))}
                    {departmentOptions.length === 0 && item.department && (
                      <MenuItem value={item.department.id}>{item.department.name}</MenuItem>
                    )}
                  </TextField>
                ) : (
                  <TextField
                    label="Department"
                    value={item.department?.name ?? 'None'}
                    fullWidth
                    helperText={
                      readOnly
                        ? undefined
                        : 'Moving a page to another department needs edit for all departments.'
                    }
                    error={!!errorFor('departmentId')}
                    slotProps={{ input: { readOnly: true } }}
                  />
                )}
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <IntegerInput
                  label="Order"
                  value={state.orderIndex}
                  onChange={(orderIndex) => update({ orderIndex })}
                  readOnly={readOnly}
                  error={errorFor('orderIndex')}
                  helperText="Lists sorted by order show lower numbers first."
                />
              </Grid>
              <Grid size={12}>
                <FormControlLabel
                  control={
                    <Switch
                      checked={state.isFeatured}
                      onChange={(e) => update({ isFeatured: e.target.checked })}
                      disabled={readOnly}
                    />
                  }
                  label="Featured"
                />
                {errorFor('isFeatured') && (
                  <FormHelperText error>{errorFor('isFeatured')}</FormHelperText>
                )}
              </Grid>
              <Grid size={12}>
                <MediaField
                  label="Thumbnail"
                  accept="images"
                  value={state.thumbnail}
                  onChange={(thumbnail) => update({ thumbnail })}
                  readOnly={readOnly}
                  error={errorFor('thumbnailMediaId')}
                  position={slotFor('thumbnail', typeKey, item.slug)}
                />
              </Grid>
            </Grid>
          </Panel>

          <TypeFieldsPanel
            title={`${typeName} details`}
            definitions={form.fields}
            fields={state.fields}
            onChange={(name, value) =>
              setState((s) => ({
                ...s,
                fields: { ...(s.fields ?? emptyFields(form)), [name]: value },
              }))
            }
            readOnly={readOnly}
            errorFor={errorFor}
          />

          <LinksPanel
            definitions={form.links}
            links={state.links}
            loaded={item.links}
            onChange={(name, next) =>
              setState((s) => ({ ...s, links: { ...s.links, [name]: next } }))
            }
            readOnly={readOnly}
            errorFor={errorFor}
          />

          <HeroPanel
            hero={state.hero}
            loadedMode={item.hero?.mode ?? null}
            onChange={(hero) => update({ hero })}
            readOnly={readOnly}
            error={errorFor('hero')}
            position={slotFor('hero', typeKey, item.slug)}
          />
          <SectionsPanel
            sections={state.sections}
            slug={item.slug}
            typeKey={typeKey}
            onChange={(sections) => update({ sections })}
            readOnly={readOnly}
            errorFor={errorFor}
            errorPaths={errors.byPath}
            warnings={warnings}
          />

          <FactsPanel
            facts={state.facts}
            onChange={(facts) => update({ facts })}
            readOnly={readOnly}
            errorFor={errorFor}
          />
          <ContactsPanel
            contacts={state.contacts}
            onChange={(contacts) => update({ contacts })}
            readOnly={readOnly}
            errorFor={errorFor}
          />
          <TagsPanel
            tags={state.tags}
            onChange={(tags) => update({ tags })}
            readOnly={readOnly}
            error={errorFor('tagIds')}
          />
          <SeoPanel
            seo={state.seo}
            page={state}
            summaryName={typeKey === 'person' ? 'role' : 'summary'}
            onChange={(seo) => update({ seo })}
            readOnly={readOnly}
            errorFor={errorFor}
          />
        </HindiProvider>
      </PositionSavedProvider>

      {leaveDialog}
      <ConfirmDialog
        open={asking !== null}
        title="Save anyway?"
        confirmLabel="Save anyway"
        onConfirm={() => void save(true)}
        onClose={() => setAsking(null)}
      >
        <Box component="ul" sx={{ m: 0, pl: 2.5 }}>
          {asking?.map((m) => (
            <li key={m}>{m}</li>
          ))}
        </Box>
      </ConfirmDialog>
    </>
  )
}

/** The publish date beside the status chip (§6 `publishedAt`; §8.1 sets it on first publish). */
function publishedLine(item: Item): string {
  if (!item.publishedAt) return 'Not published yet'
  const when = formatDateTime(item.publishedAt)
  if (item.status === 'PUBLISHED') return `Published ${when}`
  return `Publish date ${when}`
}

/**
 * Scrolls to the first field marked with an error and puts the cursor in it;
 * with none marked (only general messages), to the top, where they're listed.
 */
function goToFirstError() {
  const marked = document.querySelector<HTMLElement>('main .Mui-error')
  if (!marked) {
    window.scrollTo({ top: 0, behavior: 'smooth' })
    return
  }
  const field = marked.closest('.MuiFormControl-root, .MuiBox-root') ?? marked
  field.scrollIntoView({ behavior: 'smooth', block: 'center' })
  field
    .querySelector<HTMLElement>('input:not([type=hidden]), textarea, [contenteditable=true]')
    ?.focus({ preventScroll: true })
}
