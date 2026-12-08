'use client'

import AddOutlined from '@mui/icons-material/AddOutlined'
import DeleteOutlined from '@mui/icons-material/DeleteOutlined'
import EditOutlined from '@mui/icons-material/EditOutlined'
import Button from '@mui/material/Button'
import Chip from '@mui/material/Chip'
import IconButton from '@mui/material/IconButton'
import Paper from '@mui/material/Paper'
import Stack from '@mui/material/Stack'
import Table from '@mui/material/Table'
import TableBody from '@mui/material/TableBody'
import TableCell from '@mui/material/TableCell'
import TableContainer from '@mui/material/TableContainer'
import TableHead from '@mui/material/TableHead'
import TableRow from '@mui/material/TableRow'
import Tooltip from '@mui/material/Tooltip'
import Typography from '@mui/material/Typography'
import { useState } from 'react'
import { Can, useMe } from '@/components/session'
import { ConfirmDialog, ErrorNotice, Loading, Notice, PageHeader } from '@/components/ui'
import { can } from '@/lib/access'
import { departmentDeleteBlockedReason, type Department } from '@/lib/departments'
import { notify } from '@/lib/notify'
import { DepartmentDialog } from './department-dialog'
import { useDepartments, useDeleteDepartment } from './queries'

// cms-access-and-workflow.md §4 "Departments". Every logged-in user may list
// them; changing them needs departments.manage.
export function DepartmentsScreen() {
  const me = useMe()
  const departments = useDepartments()
  const mayEdit = can(me, 'departments.manage')
  // null: closed; 'new': adding; a department: editing it.
  const [editing, setEditing] = useState<Department | 'new' | null>(null)
  const [deleting, setDeleting] = useState<Department | null>(null)
  const remove = useDeleteDepartment()
  const askDelete = (department: Department) => {
    remove.reset()
    setDeleting(department)
  }

  return (
    <>
      <PageHeader
        title="Departments"
        subtitle="Every content item belongs to one department. Roles give access by department."
        actions={
          <Can permission="departments.manage">
            <Button
              variant="contained"
              startIcon={<AddOutlined />}
              onClick={() => setEditing('new')}
            >
              Add department
            </Button>
          </Can>
        }
      />
      {!mayEdit && <Notice>You can view departments, but not change them.</Notice>}

      {departments.error && !departments.data ? (
        <ErrorNotice error={departments.error} onRetry={() => departments.refetch()} />
      ) : !departments.data ? (
        <Loading />
      ) : (
        <TableContainer component={Paper} variant="outlined">
          <Table size="small" aria-label="Departments">
            <TableHead>
              <TableRow>
                <TableCell>Name</TableCell>
                <TableCell>Key</TableCell>
                <TableCell>Status</TableCell>
                <TableCell align="right">Order</TableCell>
                <TableCell align="right">Items</TableCell>
                {mayEdit && <TableCell />}
              </TableRow>
            </TableHead>
            <TableBody>
              {departments.data.map((department) => (
                <TableRow key={department.id} hover>
                  <TableCell>{department.name}</TableCell>
                  <TableCell>
                    <Typography component="code" variant="body2" sx={{ fontFamily: 'monospace' }}>
                      {department.key}
                    </Typography>
                  </TableCell>
                  <TableCell>
                    {department.isActive ? (
                      <Chip label="Active" size="small" color="success" variant="outlined" />
                    ) : (
                      <Chip label="Inactive" size="small" variant="outlined" />
                    )}
                  </TableCell>
                  <TableCell align="right">{department.orderIndex}</TableCell>
                  <TableCell align="right">{department.itemCount}</TableCell>
                  {mayEdit && (
                    <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                      <Tooltip title={`Edit ${department.name}`}>
                        <IconButton
                          size="small"
                          aria-label={`Edit ${department.name}`}
                          onClick={() => setEditing(department)}
                        >
                          <EditOutlined fontSize="small" />
                        </IconButton>
                      </Tooltip>
                      <DeleteButton department={department} onClick={() => askDelete(department)} />
                    </TableCell>
                  )}
                </TableRow>
              ))}
              {!departments.data.length && (
                <TableRow>
                  <TableCell colSpan={mayEdit ? 6 : 5} sx={{ py: 4, textAlign: 'center' }}>
                    <Typography color="text.secondary">No departments yet.</Typography>
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </TableContainer>
      )}

      {mayEdit && (
        <>
          <DepartmentDialog
            key={editing === null ? 'closed' : editing === 'new' ? 'new' : editing.id}
            open={editing !== null}
            department={editing === 'new' ? null : editing}
            nextOrder={Math.max(0, ...(departments.data ?? []).map((d) => d.orderIndex)) + 1}
            onClose={() => setEditing(null)}
          />
          <DeleteDepartmentDialog
            department={deleting}
            remove={remove}
            onClose={() => setDeleting(null)}
          />
        </>
      )}
    </>
  )
}

/** §4: never "web", and never one that still owns items. Disabled, with the reason. */
function DeleteButton({ department, onClick }: { department: Department; onClick: () => void }) {
  const blocked = departmentDeleteBlockedReason(department)
  const label = `Delete ${department.name}`
  return (
    // A disabled button gets no pointer events, so the tooltip hangs on a span.
    <Tooltip title={blocked ?? label}>
      <span>
        <IconButton size="small" aria-label={label} onClick={onClick} disabled={!!blocked}>
          <DeleteOutlined fontSize="small" />
        </IconButton>
      </span>
    </Tooltip>
  )
}

function DeleteDepartmentDialog({
  department,
  remove,
  onClose,
}: {
  department: Department | null
  remove: ReturnType<typeof useDeleteDepartment>
  onClose: () => void
}) {
  // Kept while the dialog animates out, so its title doesn't go blank first.
  const [shown, setShown] = useState(department)
  if (department && department !== shown) setShown(department)

  function confirm() {
    if (!department) return
    remove.mutate(department.id, {
      onSuccess: () => {
        notify(`Department “${department.name}” deleted.`, 'success')
        onClose()
      },
    })
  }

  return (
    <ConfirmDialog
      open={department !== null}
      title={`Delete the department “${shown?.name ?? ''}”?`}
      confirmLabel="Delete"
      destructive
      busy={remove.isPending}
      onConfirm={confirm}
      onClose={onClose}
    >
      <Stack spacing={1}>
        {remove.error && <ErrorNotice error={remove.error} />}
        <Typography>
          This can’t be undone. Roles that cover this department lose it. No content belongs to it.
        </Typography>
      </Stack>
    </ConfirmDialog>
  )
}
