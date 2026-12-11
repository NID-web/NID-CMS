'use client'

import Button from '@mui/material/Button'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import DialogTitle from '@mui/material/DialogTitle'
import Stack from '@mui/material/Stack'
import TextField from '@mui/material/TextField'
import { useState } from 'react'
import { useMe } from '@/components/session'
import { ErrorNotice, Loading } from '@/components/ui'
import type { UserLink } from '@/lib/invite-link'
import {
  assignableRoles,
  checkUserFields,
  NAME_MAX,
  type Role,
  type UserFieldErrors,
} from '@/lib/users'
import { useCreateUser } from './queries'
import { AT_LEAST_ONE_ROLE, RoleCheckboxes } from './role-checkboxes'

/**
 * Add a user (cms-access-and-workflow.md §3 screen H, §4). No password is set
 * here: on success the backend returns an invite link, which the caller shows.
 */
export function AddUserDialog({
  open,
  roles,
  onClose,
  onCreated,
}: {
  open: boolean
  roles: readonly Role[] | undefined
  onClose: () => void
  onCreated: (created: { name: string; link: UserLink }) => void
}) {
  const me = useMe()
  const create = useCreateUser()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [roleIds, setRoleIds] = useState<number[]>([])
  const [errors, setErrors] = useState<UserFieldErrors & { roles?: string }>({})

  function reset() {
    setName('')
    setEmail('')
    setRoleIds([])
    setErrors({})
    create.reset()
  }

  function close() {
    if (create.isPending) return
    reset()
    onClose()
  }

  function submit(event: React.FormEvent) {
    event.preventDefault()
    const found = {
      ...checkUserFields(name, email),
      ...(roleIds.length ? {} : { roles: AT_LEAST_ONE_ROLE }),
    }
    setErrors(found)
    if (Object.keys(found).length) return
    create.mutate(
      { name: name.trim(), email: email.trim(), roleIds },
      {
        onSuccess: ({ user, inviteLink }) => {
          reset()
          onCreated({ name: user.name, link: inviteLink })
        },
      },
    )
  }

  return (
    <Dialog
      open={open}
      // Once something is typed, only Cancel throws it away.
      onClose={name || email || roleIds.length ? undefined : close}
      maxWidth="sm"
      fullWidth
      aria-labelledby="add-user-title"
    >
      <form onSubmit={submit} noValidate>
        <DialogTitle id="add-user-title">Add user</DialogTitle>
        <DialogContent>
          <Stack spacing={2.5} sx={{ pt: 1 }}>
            {create.error && <ErrorNotice error={create.error} />}
            <TextField
              label="Name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              required
              fullWidth
              autoFocus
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
              error={!!errors.email}
              helperText={errors.email ?? 'They log in with this address.'}
            />
            {roles ? (
              <RoleCheckboxes
                roles={assignableRoles(me, roles)}
                value={roleIds}
                onChange={setRoleIds}
                error={errors.roles}
              />
            ) : (
              <Loading />
            )}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={close} disabled={create.isPending}>
            Cancel
          </Button>
          <Button type="submit" variant="contained" loading={create.isPending} disabled={!roles}>
            Add user
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  )
}
