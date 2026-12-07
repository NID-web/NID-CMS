'use client'

import DeleteOutlined from '@mui/icons-material/DeleteOutlined'
import Button from '@mui/material/Button'
import IconButton from '@mui/material/IconButton'
import Tooltip from '@mui/material/Tooltip'
import Typography from '@mui/material/Typography'
import { useState } from 'react'
import { useMe } from '@/components/session'
import { ConfirmDialog, ErrorNotice } from '@/components/ui'
import { notify } from '@/lib/notify'
import { roleDeleteBlockedReason, type Role } from '@/lib/roles'
import { useDeleteRole } from './queries'

/**
 * cms-access-and-workflow.md §4: "A role can be deleted only when no user has
 * it." Otherwise the button stays, disabled, and its tooltip says why.
 */
export function DeleteRoleButton({
  role,
  compact = false,
  onDeleted,
}: {
  role: Role
  /** An icon, for a table row. */
  compact?: boolean
  onDeleted?: () => void
}) {
  const me = useMe()
  const remove = useDeleteRole()
  const [confirming, setConfirming] = useState(false)
  const blocked = roleDeleteBlockedReason(me, role)
  const label = `Delete ${role.name}`

  function open() {
    remove.reset()
    setConfirming(true)
  }

  function confirm() {
    remove.mutate(role.id, {
      onSuccess: () => {
        setConfirming(false)
        notify(`Role “${role.name}” deleted.`, 'success')
        onDeleted?.()
      },
    })
  }

  // A disabled button gets no pointer events, so the tooltip hangs on a span.
  const button = compact ? (
    <IconButton aria-label={label} onClick={open} disabled={!!blocked} size="small">
      <DeleteOutlined fontSize="small" />
    </IconButton>
  ) : (
    <Button
      variant="outlined"
      color="error"
      startIcon={<DeleteOutlined />}
      onClick={open}
      disabled={!!blocked}
    >
      Delete role
    </Button>
  )

  return (
    <>
      <Tooltip title={blocked ?? (compact ? label : '')}>
        <span>{button}</span>
      </Tooltip>
      <ConfirmDialog
        open={confirming}
        title={`Delete the role “${role.name}”?`}
        confirmLabel="Delete"
        destructive
        busy={remove.isPending}
        onConfirm={confirm}
        onClose={() => setConfirming(false)}
      >
        {remove.error && <ErrorNotice error={remove.error} />}
        <Typography>This can’t be undone. No user has this role.</Typography>
      </ConfirmDialog>
    </>
  )
}
