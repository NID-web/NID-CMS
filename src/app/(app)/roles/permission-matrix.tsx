'use client'

import Checkbox from '@mui/material/Checkbox'
import FormControlLabel from '@mui/material/FormControlLabel'
import FormGroup from '@mui/material/FormGroup'
import Paper from '@mui/material/Paper'
import Stack from '@mui/material/Stack'
import Table from '@mui/material/Table'
import TableBody from '@mui/material/TableBody'
import TableCell from '@mui/material/TableCell'
import TableContainer from '@mui/material/TableContainer'
import TableHead from '@mui/material/TableHead'
import TableRow from '@mui/material/TableRow'
import Typography from '@mui/material/Typography'
import {
  ACTION_LABEL,
  columnSelection,
  CONTENT_ACTIONS,
  rowSelection,
  toggleCode,
  toggleColumn,
  toggleRow,
  type PermissionCatalog,
  type Selection,
} from '@/lib/permissions'

// cms-access-and-workflow.md §4: users.manage and roles.manage let someone
// change who can do what, themselves included.
const TOP_ADMIN = new Set(['users.manage', 'roles.manage'])

const tri = (selection: Selection) => ({
  checked: selection === 'all',
  indeterminate: selection === 'some',
})

/** Content permissions as a matrix: one row per content type, one column per action. */
export function ContentPermissionMatrix({
  catalog,
  value,
  onChange,
  disabled = false,
}: {
  catalog: PermissionCatalog
  value: readonly string[]
  onChange: (permissionCodes: string[]) => void
  disabled?: boolean
}) {
  const rows = catalog.content
  const selected = new Set(value)

  if (!rows.length) {
    return <Typography color="text.secondary">No content permissions.</Typography>
  }

  return (
    <TableContainer component={Paper} variant="outlined">
      <Table size="small" aria-label="Content permissions" stickyHeader>
        <TableHead>
          <TableRow>
            <TableCell>Content type</TableCell>
            <TableCell padding="checkbox" align="center">
              All
            </TableCell>
            {CONTENT_ACTIONS.map((action) => (
              <TableCell key={action} align="center" sx={{ whiteSpace: 'nowrap' }}>
                <Stack sx={{ alignItems: 'center' }}>
                  {ACTION_LABEL[action]}
                  <Checkbox
                    size="small"
                    disabled={disabled}
                    {...tri(columnSelection(rows, action, selected))}
                    onChange={(event) =>
                      onChange(toggleColumn(value, rows, action, event.target.checked))
                    }
                    slotProps={{
                      input: { 'aria-label': `${ACTION_LABEL[action]}: every content type` },
                    }}
                  />
                </Stack>
              </TableCell>
            ))}
          </TableRow>
        </TableHead>
        <TableBody>
          {rows.map((row) => (
            <TableRow key={row.type} hover>
              <TableCell component="th" scope="row">
                {row.label}
              </TableCell>
              <TableCell padding="checkbox" align="center">
                <Checkbox
                  size="small"
                  disabled={disabled}
                  {...tri(rowSelection(row, selected))}
                  onChange={(event) => onChange(toggleRow(value, row, event.target.checked))}
                  slotProps={{ input: { 'aria-label': `${row.label}: every action` } }}
                />
              </TableCell>
              {CONTENT_ACTIONS.map((action) => {
                const code = row.codes[action]
                return (
                  <TableCell key={action} padding="checkbox" align="center">
                    {code && (
                      <Checkbox
                        size="small"
                        disabled={disabled}
                        checked={selected.has(code)}
                        onChange={(event) =>
                          onChange(toggleCode(value, code, event.target.checked))
                        }
                        slotProps={{
                          input: { 'aria-label': `${row.label}: ${ACTION_LABEL[action]}` },
                        }}
                      />
                    )}
                  </TableCell>
                )
              })}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  )
}

/**
 * System permissions (media, menus, users…) as a checklist, by their
 * descriptions. `locked` codes show as they are and can't be changed.
 */
export function SystemPermissionList({
  catalog,
  value,
  onChange,
  disabled = false,
  locked = new Set(),
}: {
  catalog: PermissionCatalog
  value: readonly string[]
  onChange: (permissionCodes: string[]) => void
  disabled?: boolean
  locked?: ReadonlySet<string>
}) {
  if (!catalog.system.length) {
    return <Typography color="text.secondary">No system permissions.</Typography>
  }
  return (
    <FormGroup>
      {catalog.system.map((permission) => (
        <FormControlLabel
          key={permission.code}
          disabled={disabled || locked.has(permission.code)}
          sx={{ alignItems: 'flex-start', mb: 1 }}
          control={
            <Checkbox
              checked={value.includes(permission.code)}
              onChange={(event) =>
                onChange(toggleCode(value, permission.code, event.target.checked))
              }
              sx={{ mt: -0.75 }}
            />
          }
          label={
            <>
              <Typography>{permission.label}</Typography>
              <Typography variant="body2" color="text.secondary">
                {permission.code}
                {locked.has(permission.code)
                  ? ' · Only a Super Admin can change this, until NID confirms who manages users.'
                  : TOP_ADMIN.has(permission.code) &&
                    ' · For top admins only: it lets someone change who can do what.'}
              </Typography>
            </>
          }
        />
      ))}
    </FormGroup>
  )
}
