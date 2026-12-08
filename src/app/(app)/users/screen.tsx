'use client'

import PersonAddOutlined from '@mui/icons-material/PersonAddOutlined'
import SearchOutlined from '@mui/icons-material/SearchOutlined'
import Button from '@mui/material/Button'
import Chip from '@mui/material/Chip'
import InputAdornment from '@mui/material/InputAdornment'
import MuiLink from '@mui/material/Link'
import MenuItem from '@mui/material/MenuItem'
import Paper from '@mui/material/Paper'
import Stack from '@mui/material/Stack'
import Table from '@mui/material/Table'
import TableBody from '@mui/material/TableBody'
import TableCell from '@mui/material/TableCell'
import TableContainer from '@mui/material/TableContainer'
import TableHead from '@mui/material/TableHead'
import TableRow from '@mui/material/TableRow'
import TextField from '@mui/material/TextField'
import Typography from '@mui/material/Typography'
import NextLink from 'next/link'
import { useMemo, useState } from 'react'
import { requirePermission, useMe } from '@/components/session'
import { ActionBand, ErrorNotice, Loading, PageHeader, Pager } from '@/components/ui'
import { formatDate, formatDateTime, formatRelative } from '@/lib/dates'
import type { UserLink } from '@/lib/invite-link'
import { filterUsers, STATUS_LABEL, type User, type UserFilter, type UserStatus } from '@/lib/users'
import { AddUserDialog } from './add-user-dialog'
import { LinkDialog } from './link-dialog'
import { useRoles } from '../roles/queries'
import { useUsers } from './queries'
import { StatusChip } from './status-chip'

const PAGE_SIZE = 25

// cms-access-and-workflow.md §3 screen H and §4: the users list.
export const UsersScreen = requirePermission('users.manage', function UsersScreen() {
  const me = useMe()
  const users = useUsers()
  const roles = useRoles()
  const [filter, setFilter] = useState<UserFilter>({ search: '', status: '', roleId: '' })
  const [page, setPage] = useState(1)
  const [adding, setAdding] = useState(false)
  const [created, setCreated] = useState<{ name: string; link: UserLink } | null>(null)
  // Read once per visit: "3 hours ago" doesn't need to tick.
  const [now] = useState(() => Date.now())

  const shown = useMemo(() => filterUsers(users.data ?? [], filter), [users.data, filter])
  const pageRows = shown.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
  const changeFilter = (next: Partial<UserFilter>) => {
    setFilter((current) => ({ ...current, ...next }))
    setPage(1)
  }

  return (
    <>
      <PageHeader
        title="Users"
        subtitle="Everyone who can log in to the CMS. People set their own password from an invite link."
        actions={
          <Button
            variant="contained"
            startIcon={<PersonAddOutlined />}
            onClick={() => setAdding(true)}
          >
            Add user
          </Button>
        }
      />

      <ActionBand>
        <TextField
          size="small"
          placeholder="Search name or email"
          value={filter.search}
          onChange={(event) => changeFilter({ search: event.target.value })}
          slotProps={{
            htmlInput: { 'aria-label': 'Search name or email' },
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <SearchOutlined fontSize="small" />
                </InputAdornment>
              ),
            },
          }}
          sx={{ minWidth: 260 }}
        />
        <TextField
          select
          size="small"
          label="Status"
          value={filter.status}
          onChange={(event) => changeFilter({ status: event.target.value as UserStatus | '' })}
          sx={{ minWidth: 150 }}
        >
          <MenuItem value="">Any status</MenuItem>
          {Object.entries(STATUS_LABEL).map(([value, label]) => (
            <MenuItem key={value} value={value}>
              {label}
            </MenuItem>
          ))}
        </TextField>
        <TextField
          select
          size="small"
          label="Role"
          value={filter.roleId}
          onChange={(event) =>
            changeFilter({ roleId: event.target.value === '' ? '' : Number(event.target.value) })
          }
          sx={{ minWidth: 180 }}
        >
          <MenuItem value="">Any role</MenuItem>
          {roles.data?.map((role) => (
            <MenuItem key={role.id} value={role.id}>
              {role.name}
            </MenuItem>
          ))}
        </TextField>
      </ActionBand>

      {users.error && !users.data ? (
        <ErrorNotice error={users.error} onRetry={() => users.refetch()} />
      ) : !users.data ? (
        <Loading />
      ) : (
        <>
          <TableContainer component={Paper} variant="outlined">
            <Table size="small" aria-label="Users">
              <TableHead>
                <TableRow>
                  <TableCell>Name</TableCell>
                  <TableCell>Email</TableCell>
                  <TableCell>Roles</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell>Last login</TableCell>
                  <TableCell>Created</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {pageRows.map((user) => (
                  <UserRow key={user.id} user={user} isMe={user.id === me.id} now={now} />
                ))}
                {!pageRows.length && (
                  <TableRow>
                    <TableCell colSpan={6} sx={{ py: 4, textAlign: 'center' }}>
                      <Typography color="text.secondary">
                        {users.data.length ? 'No users match these filters.' : 'No users yet.'}
                      </Typography>
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </TableContainer>
          <Pager page={page} pageSize={PAGE_SIZE} total={shown.length} onPageChange={setPage} />
        </>
      )}

      <AddUserDialog
        open={adding}
        roles={roles.data}
        onClose={() => setAdding(false)}
        onCreated={(next) => {
          setAdding(false)
          setCreated(next)
        }}
      />
      <LinkDialog
        link={created?.link ?? null}
        name={created?.name ?? ''}
        onClose={() => setCreated(null)}
      />
    </>
  )
})

function UserRow({ user, isMe, now }: { user: User; isMe: boolean; now: number }) {
  return (
    <TableRow hover>
      <TableCell>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
          <MuiLink component={NextLink} href={`/users/${user.id}`} underline="hover">
            {user.name}
          </MuiLink>
          {isMe && <Chip label="You" size="small" variant="outlined" />}
        </Stack>
      </TableCell>
      <TableCell>{user.email}</TableCell>
      <TableCell>
        <Stack direction="row" useFlexGap spacing={0.5} sx={{ flexWrap: 'wrap' }}>
          {user.roles.map((role) => (
            <Chip key={role.id} label={role.name} size="small" />
          ))}
        </Stack>
      </TableCell>
      <TableCell>
        <StatusChip status={user.status} />
      </TableCell>
      <TableCell sx={{ whiteSpace: 'nowrap' }}>
        {user.lastLoginAt ? (
          <span title={formatDateTime(user.lastLoginAt)}>
            {formatRelative(user.lastLoginAt, now)}
          </span>
        ) : (
          <Typography component="span" variant="body2" color="text.secondary">
            Never
          </Typography>
        )}
      </TableCell>
      <TableCell sx={{ whiteSpace: 'nowrap' }}>{formatDate(user.createdAt)}</TableCell>
    </TableRow>
  )
}
