'use client'

import Autocomplete from '@mui/material/Autocomplete'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import FormControlLabel from '@mui/material/FormControlLabel'
import FormHelperText from '@mui/material/FormHelperText'
import Stack from '@mui/material/Stack'
import Switch from '@mui/material/Switch'
import TextField from '@mui/material/TextField'
import Typography from '@mui/material/Typography'
import NextLink from 'next/link'
import { useMemo, useState } from 'react'
import { useMe } from '@/components/session'
import { ErrorNotice, Loading, Panel } from '@/components/ui'
import { can } from '@/lib/access'
import type { Department } from '@/lib/departments'
import { buildCatalog, catalogFromCodes, lockedPermissions } from '@/lib/permissions'
import {
  checkRoleForm,
  EMPTY_ROLE_FORM,
  ROLE_DESCRIPTION_MAX,
  ROLE_NAME_MAX,
  roleBody,
  roleToForm,
  type Language,
  type Role,
  type RoleBody,
  type RoleForm,
  type RoleFormErrors,
} from '@/lib/roles'
import { useLeaveGuard } from '@/components/editor/useLeaveGuard'
import { useDepartments } from '../departments/queries'
import { ContentPermissionMatrix, SystemPermissionList } from './permission-matrix'
import { useLanguages, usePermissions } from './queries'

/**
 * The role form (cms-access-and-workflow.md §4 "Roles"): permissions, the
 * departments it covers (or All) and the languages it covers (or All). With
 * `readOnly` everything shows and nothing can change.
 */
export function RoleEditor({
  role,
  readOnly = false,
  saving,
  error,
  submitLabel,
  onSubmit,
}: {
  role?: Role
  readOnly?: boolean
  saving: boolean
  error: unknown
  submitLabel: string
  onSubmit: (body: RoleBody) => void
}) {
  const me = useMe()
  const departments = useDepartments()
  const languages = useLanguages()
  // GET /cms/permissions needs roles.manage (§4 APIs); without it the read-only
  // view is built from the role's own codes.
  const mayEdit = can(me, 'roles.manage')
  const permissions = usePermissions(mayEdit)

  const initial = useMemo(() => (role ? roleToForm(role) : EMPTY_ROLE_FORM), [role])
  const [form, setForm] = useState<RoleForm>(initial)
  const [errors, setErrors] = useState<RoleFormErrors>({})
  const change = (next: Partial<RoleForm>) => setForm((current) => ({ ...current, ...next }))

  const catalog = useMemo(
    () =>
      permissions.data
        ? buildCatalog(permissions.data)
        : mayEdit
          ? null
          : catalogFromCodes(role?.permissionCodes ?? []),
    [permissions.data, mayEdit, role],
  )
  const changed = JSON.stringify(roleBody(form)) !== JSON.stringify(roleBody(initial))
  const leaveDialog = useLeaveGuard(changed && !saving && !readOnly)

  const loadError =
    (!departments.data && departments.error) ||
    (!languages.data && languages.error) ||
    (!catalog && permissions.error)
  if (loadError) {
    return (
      <ErrorNotice
        error={loadError}
        onRetry={() => {
          void departments.refetch()
          void languages.refetch()
          if (mayEdit) void permissions.refetch()
        }}
      />
    )
  }
  if (!departments.data || !languages.data || !catalog) return <Loading />

  function submit(event: React.FormEvent) {
    event.preventDefault()
    const found = checkRoleForm(form)
    setErrors(found)
    if (Object.keys(found).length) return
    onSubmit(roleBody(form))
  }

  return (
    <Box component="form" onSubmit={submit} noValidate>
      {leaveDialog}
      <Panel title="Details">
        <Stack spacing={2}>
          <TextField
            label="Name"
            value={form.name}
            onChange={(event) => change({ name: event.target.value })}
            required
            fullWidth
            disabled={readOnly}
            error={!!errors.name}
            helperText={errors.name ?? 'For example “RTI Editor”. Each role needs its own name.'}
            slotProps={{ htmlInput: { maxLength: ROLE_NAME_MAX } }}
          />
          <TextField
            label="Description"
            value={form.description}
            onChange={(event) => change({ description: event.target.value })}
            fullWidth
            multiline
            minRows={2}
            disabled={readOnly}
            error={!!errors.description}
            helperText={errors.description ?? 'Who this role is for. Optional.'}
            slotProps={{ htmlInput: { maxLength: ROLE_DESCRIPTION_MAX } }}
          />
        </Stack>
      </Panel>

      <Panel title="Departments">
        <ScopePicker
          kind="departments"
          all={form.allDepartments}
          onAllChange={(allDepartments) => change({ allDepartments })}
          options={departmentOptions(departments.data, form.departmentIds)}
          value={form.departmentIds}
          onChange={(departmentIds) => change({ departmentIds })}
          disabled={readOnly}
        />
      </Panel>

      <Panel title="Languages">
        <ScopePicker
          kind="languages"
          all={form.allLanguages}
          onAllChange={(allLanguages) => change({ allLanguages })}
          options={languageOptions(languages.data, form.languageCodes)}
          value={form.languageCodes}
          onChange={(languageCodes) => change({ languageCodes })}
          disabled={readOnly}
        />
      </Panel>

      <Panel title="Content permissions">
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          What this role can do with each type of content, within its departments and languages. The
          “All” row and column boxes select a whole row or column.
        </Typography>
        <ContentPermissionMatrix
          catalog={catalog}
          value={form.permissionCodes}
          onChange={(permissionCodes) => change({ permissionCodes })}
          disabled={readOnly}
        />
      </Panel>

      <Panel title="System permissions">
        <SystemPermissionList
          catalog={catalog}
          value={form.permissionCodes}
          onChange={(permissionCodes) => change({ permissionCodes })}
          disabled={readOnly}
          locked={lockedPermissions(me)}
        />
      </Panel>

      {!readOnly && (
        <Stack spacing={2}>
          {error ? <ErrorNotice error={error} /> : null}
          {Object.keys(errors).length > 0 && (
            <Typography color="error" variant="body2">
              Check the fields marked above.
            </Typography>
          )}
          <Typography variant="body2" color="text.secondary">
            Changes apply to everyone with this role from their next action in the CMS.
          </Typography>
          <Stack direction="row" spacing={1}>
            <Button
              type="submit"
              variant="contained"
              loading={saving}
              disabled={!!role && !changed}
            >
              {submitLabel}
            </Button>
            <Button component={NextLink} href="/roles" disabled={saving}>
              Cancel
            </Button>
          </Stack>
        </Stack>
      )}
    </Box>
  )
}

interface ScopeOption<T> {
  value: T
  label: string
}

/**
 * Active departments for the picker (§4: inactive ones are hidden from
 * pickers), plus any inactive one the role already covers, so it stays visible
 * and can be removed.
 */
function departmentOptions(all: readonly Department[], chosen: readonly number[]) {
  return all
    .filter((department) => department.isActive || chosen.includes(department.id))
    .map((department) => ({
      value: department.id,
      label: department.isActive ? department.name : `${department.name} (inactive)`,
    }))
}

function languageOptions(all: readonly Language[], chosen: readonly string[]) {
  return all
    .filter((language) => language.isActive || chosen.includes(language.code))
    .map((language) => {
      const name =
        language.nativeName && language.nativeName !== language.name
          ? `${language.name} (${language.nativeName})`
          : language.name
      return { value: language.code, label: language.isActive ? name : `${name} (inactive)` }
    })
}

const SCOPE_TEXT = {
  departments: {
    all: 'All departments',
    one: 'department',
    pick: 'Departments',
    empty: 'No departments chosen: this role gives no access to any department’s content.',
  },
  languages: {
    all: 'All languages',
    one: 'language',
    pick: 'Languages',
    empty: 'No languages chosen: this role gives no access to content in any language.',
  },
} as const

/**
 * §4: "All departments" and "All languages" are explicit switches, not "every
 * box ticked", so one added later is covered automatically and a forgotten
 * pick gives no access rather than full access.
 */
function ScopePicker<T extends string | number>({
  kind,
  all,
  onAllChange,
  options,
  value,
  onChange,
  disabled,
}: {
  kind: keyof typeof SCOPE_TEXT
  all: boolean
  onAllChange: (all: boolean) => void
  options: ScopeOption<T>[]
  value: readonly T[]
  onChange: (value: T[]) => void
  disabled: boolean
}) {
  const text = SCOPE_TEXT[kind]
  const selected = options.filter((option) => value.includes(option.value))

  return (
    <Stack spacing={2}>
      <Box>
        <FormControlLabel
          disabled={disabled}
          control={<Switch checked={all} onChange={(event) => onAllChange(event.target.checked)} />}
          label={text.all}
        />
        <FormHelperText sx={{ mt: 0 }}>
          “{text.all}” also covers any {text.one} added later. Otherwise choose them below; leaving
          the list empty gives no access.
        </FormHelperText>
      </Box>
      {!all && (
        <Autocomplete
          multiple
          disableCloseOnSelect
          disabled={disabled}
          options={options}
          value={selected}
          onChange={(_event, next) => onChange(next.map((option) => option.value))}
          getOptionLabel={(option) => option.label}
          isOptionEqualToValue={(option, chosen) => option.value === chosen.value}
          renderInput={(params) => (
            <TextField
              {...params}
              label={text.pick}
              placeholder={selected.length ? undefined : `Choose ${kind}`}
              helperText={selected.length ? undefined : text.empty}
              slotProps={{
                ...params.slotProps,
                formHelperText: { sx: { color: 'warning.dark' } },
              }}
            />
          )}
        />
      )}
    </Stack>
  )
}
