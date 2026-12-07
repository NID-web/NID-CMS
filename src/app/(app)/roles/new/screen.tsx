'use client'

import Box from '@mui/material/Box'
import { useRouter } from 'next/navigation'
import { requirePermission } from '@/components/session'
import { PageHeader } from '@/components/ui'
import { notify } from '@/lib/notify'
import { BackToRoles } from '../back-to-roles'
import { useCreateRole } from '../queries'
import { RoleEditor } from '../role-editor'

export const NewRoleScreen = requirePermission('roles.manage', function NewRoleScreen() {
  const router = useRouter()
  const create = useCreateRole()

  return (
    <Box sx={{ maxWidth: 960 }}>
      <BackToRoles />
      <PageHeader title="New role" />
      <RoleEditor
        saving={create.isPending}
        error={create.error}
        submitLabel="Create role"
        onSubmit={(body) =>
          create.mutate(body, {
            onSuccess: (role) => {
              notify(`Role “${role.name}” created.`, 'success')
              router.push('/roles')
            },
          })
        }
      />
    </Box>
  )
})
