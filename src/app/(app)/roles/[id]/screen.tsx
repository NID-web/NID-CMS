'use client'

import Box from '@mui/material/Box'
import Chip from '@mui/material/Chip'
import Stack from '@mui/material/Stack'
import { useRouter } from 'next/navigation'
import { requirePermission, useMe } from '@/components/session'
import { ErrorNotice, Loading, Notice, PageHeader } from '@/components/ui'
import { ApiError } from '@/lib/api/client'
import { notify } from '@/lib/notify'
import { ROLES_READ_PERMISSIONS, roleReadOnlyReason, type Role } from '@/lib/roles'
import { BackToRoles } from '../back-to-roles'
import { DeleteRoleButton } from '../delete-role-button'
import { useRole, useUpdateRole } from '../queries'
import { RoleEditor } from '../role-editor'

// cms-access-and-workflow.md §4 "Roles": one role. Read-only when the backend
// would refuse a change (system role, a role you hold, no roles.manage); its
// message still shows if it refuses anyway.
export const RoleScreen = requirePermission(
  ROLES_READ_PERMISSIONS,
  function RoleScreen({ id }: { id: string }) {
    const roleId = /^[1-9]\d*$/.test(id) ? Number(id) : null
    return roleId === null ? <NotFound /> : <RoleDetail id={roleId} />
  },
)

function RoleDetail({ id }: { id: number }) {
  const me = useMe()
  const router = useRouter()
  const role = useRole(id)
  // Here, not in the keyed form below: the form remounts when the saved role
  // comes back, and a mutation's callbacks die with the component that ran it.
  const update = useUpdateRole(id)

  if (role.error instanceof ApiError && role.error.status === 404) return <NotFound />
  if (role.error && !role.data) {
    return (
      <>
        <BackToRoles />
        <ErrorNotice error={role.error} onRetry={() => role.refetch()} />
      </>
    )
  }
  if (!role.data) return <Loading />

  const readOnly = roleReadOnlyReason(me, role.data)
  return (
    <Box sx={{ maxWidth: 960 }}>
      <BackToRoles />
      <PageHeader
        title={role.data.name}
        subtitle={<Subtitle role={role.data} />}
        actions={
          readOnly ? undefined : (
            <DeleteRoleButton role={role.data} onDeleted={() => router.push('/roles')} />
          )
        }
      />
      {readOnly && <Notice>{readOnly}</Notice>}
      {/* Keyed by what the backend holds, so the form starts again from it after a save. */}
      <RoleEditor
        key={JSON.stringify(role.data)}
        role={role.data}
        readOnly={!!readOnly}
        saving={update.isPending}
        error={update.error}
        submitLabel="Save changes"
        onSubmit={(body) =>
          update.mutate(body, { onSuccess: () => notify('Role saved.', 'success') })
        }
      />
    </Box>
  )
}

function Subtitle({ role }: { role: Role }) {
  const users =
    role.userCount === 1 ? '1 user has this role' : `${role.userCount} users have this role`
  return (
    <Stack direction="row" spacing={1} component="span" sx={{ alignItems: 'center' }}>
      <span>{users}</span>
      {role.isSystem && (
        <Chip label="System" size="small" color="primary" variant="outlined" component="span" />
      )}
    </Stack>
  )
}

function NotFound() {
  return (
    <>
      <BackToRoles />
      <Notice severity="warning">This role doesn’t exist, or was deleted.</Notice>
    </>
  )
}
