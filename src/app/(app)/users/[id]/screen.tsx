'use client'

import ArrowBack from '@mui/icons-material/ArrowBack'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Chip from '@mui/material/Chip'
import Stack from '@mui/material/Stack'
import TextField from '@mui/material/TextField'
import Typography from '@mui/material/Typography'
import NextLink from 'next/link'
import { useState } from 'react'
import { useLeaveGuard } from '@/components/editor/useLeaveGuard'
import { requirePermission, useMe } from '@/components/session'
import { ConfirmDialog, ErrorNotice, Loading, Notice, PageHeader, Panel } from '@/components/ui'
import { ApiError, type Me } from '@/lib/api/client'
import { formatDateTime } from '@/lib/dates'
import type { UserLink } from '@/lib/invite-link'
import { notify } from '@/lib/notify'
import {
  assignableRoles,
  canChangeRoles,
  canDeactivate,
  canManageAccount,
  checkUserFields,
  NAME_MAX,
  type Role,
  type User,
  type UserFieldErrors,
} from '@/lib/users'
import { LinkDialog } from '../link-dialog'
import { useRoles } from '../../roles/queries'
import { useCreateLink, useSetActive, useSetRoles, useUpdateUser, useUser } from '../queries'
import { AT_LEAST_ONE_ROLE, RoleCheckboxes } from '../role-checkboxes'
import { StatusChip } from '../status-chip'

// cms-access-and-workflow.md §3 screen H and §4: one user. Each control is
// shown only when the backend would allow it, for display only; when the
// backend refuses anyway, its message appears next to the control.
export const UserScreen = requirePermission(
  'users.manage',
  function UserScreen({ id }: { id: string }) {
    const userId = /^[1-9]\d*$/.test(id) ? Number(id) : null
    return userId === null ? <NotFound /> : <UserDetail id={userId} />
  },
)

function UserDetail({ id }: { id: number }) {
  const me = useMe()
  const user = useUser(id)
  const roles = useRoles()

  if (user.error instanceof ApiError && user.error.status === 404) return <NotFound />
  const error = (!user.data && user.error) || (!roles.data && roles.error)
  if (error) {
    return (
      <>
        <BackToUsers />
        <ErrorNotice
          error={error}
          onRetry={() => {
            void user.refetch()
            void roles.refetch()
          }}
        />
      </>
    )
  }
  // Both are needed to tell a Super Admin's account apart (lib/users.ts).
  if (!user.data || !roles.data) return <Loading />

  const target = user.data
  const isMe = target.id === me.id
  const canManage = canManageAccount(me, target, roles.data)

  return (
    <Box sx={{ maxWidth: 760 }}>
      <BackToUsers />
      <PageHeader
        title={target.name}
        subtitle={
          <Stack direction="row" spacing={1} component="span" sx={{ alignItems: 'center' }}>
            <span>{target.email}</span>
            {isMe && <Chip label="You" size="small" variant="outlined" component="span" />}
          </Stack>
        }
      />
      {!canManage && <Notice>Only a Super Admin can change a Super Admin’s account.</Notice>}
      {/* Keyed by the saved values, so a form starts again from what the backend now holds. */}
      <DetailsPanel key={`${target.name}\n${target.email}`} user={target} canManage={canManage} />
      <RolesPanel
        key={target.roles.map((role) => role.id).join()}
        user={target}
        roles={roles.data}
        me={me}
        canChange={canChangeRoles(me, target, roles.data)}
      />
      {/* Your own password is changed on Change password, not with a link. */}
      {canManage && !isMe && <LinksPanel user={target} />}
      <StatusPanel user={target} me={me} roles={roles.data} canManage={canManage} />
    </Box>
  )
}

function DetailsPanel({ user, canManage }: { user: User; canManage: boolean }) {
  const update = useUpdateUser(user.id)
  const [name, setName] = useState(user.name)
  const [email, setEmail] = useState(user.email)
  const [errors, setErrors] = useState<UserFieldErrors>({})
  const changes = {
    ...(name.trim() !== user.name && { name: name.trim() }),
    ...(email.trim().toLowerCase() !== user.email && { email: email.trim() }),
  }
  const changed = Object.keys(changes).length > 0
  const leaveDialog = useLeaveGuard(changed && !update.isPending)

  function save(event: React.FormEvent) {
    event.preventDefault()
    const found = checkUserFields(name, email)
    setErrors(found)
    if (Object.keys(found).length || !changed) return
    update.mutate(changes, { onSuccess: () => notify('Saved.', 'success') })
  }

  return (
    <Panel title="Details">
      {leaveDialog}
      <Stack component="form" spacing={2} onSubmit={save} noValidate>
        {update.error && <ErrorNotice error={update.error} />}
        <TextField
          label="Name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          required
          fullWidth
          disabled={!canManage}
          error={!!errors.name}
          helperText={errors.name}
          slotProps={{ htmlInput: { maxLength: NAME_MAX } }}
        />
        <TextField
          label="Email"
          type="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          required
          fullWidth
          autoComplete="off"
          disabled={!canManage}
          error={!!errors.email}
          helperText={errors.email ?? 'They log in with this address.'}
        />
        {canManage && (
          <Box>
            <Button
              type="submit"
              variant="contained"
              disabled={!changed}
              loading={update.isPending}
            >
              Save details
            </Button>
          </Box>
        )}
      </Stack>
    </Panel>
  )
}

function RolesPanel({
  user,
  roles,
  me,
  canChange,
}: {
  user: User
  roles: readonly Role[]
  me: Me
  canChange: boolean
}) {
  const setRoles = useSetRoles(user.id)
  const saved = user.roles.map((role) => role.id)
  const [roleIds, setRoleIds] = useState(saved)
  const [error, setError] = useState<string>()
  const changed =
    roleIds.length !== saved.length || roleIds.some((roleId) => !saved.includes(roleId))
  const leaveDialog = useLeaveGuard(canChange && changed && !setRoles.isPending)

  function save() {
    if (!roleIds.length) return setError(AT_LEAST_ONE_ROLE)
    setError(undefined)
    setRoles.mutate(roleIds, { onSuccess: () => notify('Roles saved.', 'success') })
  }

  if (!canChange) {
    return (
      <Panel title="Roles">
        <Stack direction="row" useFlexGap spacing={1} sx={{ flexWrap: 'wrap' }}>
          {user.roles.map((role) => (
            <Chip key={role.id} label={role.name} />
          ))}
        </Stack>
        {user.id === me.id && (
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5 }}>
            You can’t change your own roles. Ask a Super Admin.
          </Typography>
        )}
      </Panel>
    )
  }

  return (
    <Panel title="Roles">
      {leaveDialog}
      <Stack spacing={2}>
        {setRoles.error && <ErrorNotice error={setRoles.error} />}
        <RoleCheckboxes
          roles={assignableRoles(me, roles)}
          value={roleIds}
          onChange={setRoleIds}
          error={error}
        />
        <Typography variant="body2" color="text.secondary">
          The new roles apply from their next action in the CMS; they don’t need to log in again.
        </Typography>
        <Box>
          <Button
            variant="contained"
            onClick={save}
            disabled={!changed}
            loading={setRoles.isPending}
          >
            Save roles
          </Button>
        </Box>
      </Stack>
    </Panel>
  )
}

function LinksPanel({ user }: { user: User }) {
  const createLink = useCreateLink(user.id)
  const [link, setLink] = useState<UserLink | null>(null)
  const active = user.status === 'ACTIVE'
  const get = (purpose: UserLink['purpose']) => createLink.mutate(purpose, { onSuccess: setLink })

  return (
    <Panel title="Invite and reset links">
      <Stack spacing={2}>
        {createLink.error && <ErrorNotice error={createLink.error} />}
        {/* §3 "Invite and password reset": there's no email service yet. */}
        <Typography variant="body2">
          There is no email yet, so you share the link with {user.name} yourself. Use an invite link
          if they haven’t set a password yet (valid for 3 days), or a reset link if they’ve
          forgotten it (valid for 1 hour). A new link cancels the previous one.
        </Typography>
        {!active && (
          <Typography variant="body2" color="text.secondary">
            Activate the account first to create a link.
          </Typography>
        )}
        <Stack direction="row" spacing={1}>
          <Button
            variant="outlined"
            onClick={() => get('INVITE')}
            disabled={!active || createLink.isPending}
            loading={createLink.isPending && createLink.variables === 'INVITE'}
          >
            Get invite link
          </Button>
          <Button
            variant="outlined"
            onClick={() => get('RESET')}
            disabled={!active || createLink.isPending}
            loading={createLink.isPending && createLink.variables === 'RESET'}
          >
            Get reset link
          </Button>
        </Stack>
      </Stack>
      <LinkDialog link={link} name={user.name} replacesEarlier onClose={() => setLink(null)} />
    </Panel>
  )
}

function StatusPanel({
  user,
  me,
  roles,
  canManage,
}: {
  user: User
  me: Me
  roles: readonly Role[]
  canManage: boolean
}) {
  const setActive = useSetActive(user.id)
  const [confirming, setConfirming] = useState(false)
  const active = user.status === 'ACTIVE'
  const offerDeactivate = canDeactivate(me, user, roles)
  const offerActivate = !active && canManage

  function open() {
    setActive.reset()
    setConfirming(true)
  }

  function confirm() {
    setActive.mutate(!active, {
      onSuccess: () => {
        setConfirming(false)
        notify(active ? `${user.name} is deactivated.` : `${user.name} is active again.`, 'success')
      },
    })
  }

  return (
    <Panel title="Account">
      <Stack spacing={1.5}>
        <Row label="Status">
          <StatusChip status={user.status} />
        </Row>
        <Row label="Last login">
          {user.lastLoginAt ? formatDateTime(user.lastLoginAt) : 'Never'}
        </Row>
        <Row label="Created">{formatDateTime(user.createdAt)}</Row>
        {user.id === me.id && (
          <Typography variant="body2" color="text.secondary">
            You can’t deactivate your own account.
          </Typography>
        )}
        {(offerDeactivate || offerActivate) && (
          <Box sx={{ pt: 1 }}>
            <Button variant="outlined" color={active ? 'error' : 'primary'} onClick={open}>
              {active ? 'Deactivate' : 'Activate'}
            </Button>
          </Box>
        )}
      </Stack>
      <ConfirmDialog
        open={confirming}
        title={active ? `Deactivate ${user.name}?` : `Activate ${user.name}?`}
        confirmLabel={active ? 'Deactivate' : 'Activate'}
        destructive={active}
        busy={setActive.isPending}
        onConfirm={confirm}
        onClose={() => setConfirming(false)}
      >
        {/* The backend's refusal (e.g. the last active Super Admin) shows here. */}
        {setActive.error && <ErrorNotice error={setActive.error} />}
        <Typography>
          {active
            ? // §3: "Deactivate a user: logs them out everywhere immediately".
              'They will be logged out everywhere immediately and can’t log in until the account is activated again. Any open invite or reset link stops working.'
            : 'They will be able to log in again with their existing password.'}
        </Typography>
      </ConfirmDialog>
    </Panel>
  )
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
      <Typography variant="body2" color="text.secondary" sx={{ width: 100, flexShrink: 0 }}>
        {label}
      </Typography>
      <Typography component="div" variant="body2">
        {children}
      </Typography>
    </Stack>
  )
}

function BackToUsers() {
  return (
    <Button component={NextLink} href="/users" startIcon={<ArrowBack />} sx={{ mb: 2, ml: -1 }}>
      All users
    </Button>
  )
}

function NotFound() {
  return (
    <>
      <BackToUsers />
      <Notice severity="warning">This user doesn’t exist, or was removed.</Notice>
    </>
  )
}
