'use client'

import Button from '@mui/material/Button'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import DialogTitle from '@mui/material/DialogTitle'
import FormControlLabel from '@mui/material/FormControlLabel'
import FormHelperText from '@mui/material/FormHelperText'
import Stack from '@mui/material/Stack'
import Switch from '@mui/material/Switch'
import TextField from '@mui/material/TextField'
import { useState } from 'react'
import { ErrorNotice } from '@/components/ui'
import {
  checkDepartmentFields,
  DEPARTMENT_KEY_MAX,
  DEPARTMENT_NAME_MAX,
  type Department,
  type DepartmentFieldErrors,
} from '@/lib/departments'
import { notify } from '@/lib/notify'
import { useCreateDepartment, useUpdateDepartment } from './queries'

// §4 "Departments": the key is fixed once created, because imports use it.
const KEY_IS_FIXED = 'Imports use the key, so it can’t be changed after the department is created.'

/** Add a department (`department` null) or edit one. Mounted afresh for each. */
export function DepartmentDialog({
  open,
  department,
  nextOrder,
  onClose,
}: {
  open: boolean
  department: Department | null
  /** Where a new department goes: after the others. */
  nextOrder: number
  onClose: () => void
}) {
  const create = useCreateDepartment()
  const update = useUpdateDepartment(department?.id ?? 0)
  const mutation = department ? update : create
  const [key, setKey] = useState('')
  const [name, setName] = useState(department?.name ?? '')
  const [order, setOrder] = useState(String(department?.orderIndex ?? ''))
  const [active, setActive] = useState(department?.isActive ?? true)
  const [errors, setErrors] = useState<DepartmentFieldErrors>({})

  function close() {
    if (!mutation.isPending) onClose()
  }
  const changed =
    key !== '' ||
    name !== (department?.name ?? '') ||
    order !== String(department?.orderIndex ?? '') ||
    active !== (department?.isActive ?? true)

  function submit(event: React.FormEvent) {
    event.preventDefault()
    const found = department
      ? checkDepartmentFields({ name, orderIndex: order })
      : checkDepartmentFields({ key, name })
    setErrors(found)
    if (Object.keys(found).length) return

    if (department) {
      const changes = {
        ...(name.trim() !== department.name && { name: name.trim() }),
        ...(Number(order) !== department.orderIndex && { orderIndex: Number(order) }),
        ...(active !== department.isActive && { isActive: active }),
      }
      if (!Object.keys(changes).length) return onClose()
      update.mutate(changes, {
        onSuccess: (saved) => {
          notify(`Department “${saved.name}” saved.`, 'success')
          onClose()
        },
      })
    } else {
      create.mutate(
        { key: key.trim(), name: name.trim(), orderIndex: nextOrder },
        {
          onSuccess: (saved) => {
            notify(`Department “${saved.name}” added.`, 'success')
            onClose()
          },
        },
      )
    }
  }

  const title = department ? `Edit ${department.name}` : 'Add department'
  return (
    <Dialog
      open={open}
      // With changes, only Cancel throws them away.
      onClose={changed ? undefined : close}
      maxWidth="xs"
      fullWidth
      aria-labelledby="department-title"
    >
      <form onSubmit={submit} noValidate>
        <DialogTitle id="department-title">{title}</DialogTitle>
        <DialogContent>
          <Stack spacing={2.5} sx={{ pt: 1 }}>
            {mutation.error && <ErrorNotice error={mutation.error} />}
            {department ? (
              <TextField label="Key" value={department.key} disabled helperText={KEY_IS_FIXED} />
            ) : (
              <TextField
                label="Key"
                value={key}
                onChange={(event) => setKey(event.target.value)}
                required
                autoFocus
                autoComplete="off"
                error={!!errors.key}
                helperText={
                  // The key is fixed for good, so that note stays even beside an error.
                  `${errors.key ?? 'Lowercase letters, digits and hyphens, e.g. rti.'} ${KEY_IS_FIXED}`
                }
                slotProps={{ htmlInput: { maxLength: DEPARTMENT_KEY_MAX, spellCheck: false } }}
              />
            )}
            <TextField
              label="Name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              required
              autoFocus={!!department}
              error={!!errors.name}
              helperText={errors.name ?? 'Shown in the CMS. It can be changed later.'}
              slotProps={{ htmlInput: { maxLength: DEPARTMENT_NAME_MAX } }}
            />
            {department && (
              <>
                <TextField
                  label="Order"
                  value={order}
                  onChange={(event) => setOrder(event.target.value)}
                  required
                  error={!!errors.orderIndex}
                  helperText={errors.orderIndex ?? 'Lists show lower numbers first.'}
                  slotProps={{ htmlInput: { inputMode: 'numeric' } }}
                />
                <div>
                  <FormControlLabel
                    control={
                      <Switch
                        checked={active}
                        onChange={(event) => setActive(event.target.checked)}
                      />
                    }
                    label="Active"
                  />
                  {/* §4: "Inactive departments are hidden from pickers." */}
                  <FormHelperText sx={{ mt: 0 }}>
                    An inactive department is hidden from pickers, such as the role form’s.
                  </FormHelperText>
                </div>
              </>
            )}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={close} disabled={mutation.isPending}>
            Cancel
          </Button>
          <Button type="submit" variant="contained" loading={mutation.isPending}>
            {department ? 'Save' : 'Add department'}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  )
}
