'use client'

import AddOutlined from '@mui/icons-material/AddOutlined'
import Button from '@mui/material/Button'
import Chip from '@mui/material/Chip'
import MuiLink from '@mui/material/Link'
import Paper from '@mui/material/Paper'
import Stack from '@mui/material/Stack'
import Table from '@mui/material/Table'
import TableBody from '@mui/material/TableBody'
import TableCell from '@mui/material/TableCell'
import TableContainer from '@mui/material/TableContainer'
import TableHead from '@mui/material/TableHead'
import TableRow from '@mui/material/TableRow'
import Typography from '@mui/material/Typography'
import NextLink from 'next/link'
import { Can, requirePermission, useMe } from '@/components/session'
import { ErrorNotice, Loading, Notice, PageHeader } from '@/components/ui'
import { can } from '@/lib/access'
import {
  departmentsSummary,
  languagesSummary,
  ROLES_READ_PERMISSIONS,
  type Role,
} from '@/lib/roles'
import { DeleteRoleButton } from './delete-role-button'
import { useLanguages, useRoles } from './queries'

// cms-access-and-workflow.md §4: the roles list. Only roles.manage may change roles.
export const RolesScreen = requirePermission(ROLES_READ_PERMISSIONS, function RolesScreen() {
  const me = useMe()
  const roles = useRoles()
  const languages = useLanguages()
  const mayEdit = can(me, 'roles.manage')

  return (
    <>
      <PageHeader
        title="Roles"
        subtitle="A role is a set of permissions, the departments it covers and the languages it covers. People get all their access from their roles."
        actions={
          <Can permission="roles.manage">
            <Button
              component={NextLink}
              href="/roles/new"
              variant="contained"
              startIcon={<AddOutlined />}
            >
              New role
            </Button>
          </Can>
        }
      />
      {!mayEdit && <Notice>You can view roles, but not change them.</Notice>}

      {roles.error && !roles.data ? (
        <ErrorNotice error={roles.error} onRetry={() => roles.refetch()} />
      ) : !roles.data ? (
        <Loading />
      ) : (
        <TableContainer component={Paper} variant="outlined">
          <Table size="small" aria-label="Roles">
            <TableHead>
              <TableRow>
                <TableCell>Name</TableCell>
                <TableCell>Description</TableCell>
                <TableCell align="right">Users</TableCell>
                <TableCell>Departments</TableCell>
                <TableCell>Languages</TableCell>
                {mayEdit && <TableCell />}
              </TableRow>
            </TableHead>
            <TableBody>
              {roles.data.map((role) => (
                <RoleRow
                  key={role.id}
                  role={role}
                  held={me.roles.some((held) => held.id === role.id)}
                  languagesText={languagesSummary(role, languages.data)}
                  mayEdit={mayEdit}
                />
              ))}
              {!roles.data.length && (
                <TableRow>
                  <TableCell colSpan={mayEdit ? 6 : 5} sx={{ py: 4, textAlign: 'center' }}>
                    <Typography color="text.secondary">No roles yet.</Typography>
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </TableContainer>
      )}
    </>
  )
})

function RoleRow({
  role,
  held,
  languagesText,
  mayEdit,
}: {
  role: Role
  held: boolean
  languagesText: string
  mayEdit: boolean
}) {
  return (
    <TableRow hover>
      <TableCell>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
          <MuiLink component={NextLink} href={`/roles/${role.id}`} underline="hover">
            {role.name}
          </MuiLink>
          {role.isSystem && <Chip label="System" size="small" color="primary" variant="outlined" />}
          {held && <Chip label="Yours" size="small" variant="outlined" />}
        </Stack>
      </TableCell>
      <TableCell>
        <Typography variant="body2" color={role.description ? 'text.primary' : 'text.secondary'}>
          {role.description || '—'}
        </Typography>
      </TableCell>
      <TableCell align="right">{role.userCount}</TableCell>
      <TableCell>{departmentsSummary(role)}</TableCell>
      <TableCell>{languagesText}</TableCell>
      {mayEdit && (
        <TableCell align="right">
          <DeleteRoleButton role={role} compact />
        </TableCell>
      )}
    </TableRow>
  )
}
