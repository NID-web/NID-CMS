import Chip from '@mui/material/Chip'
import { CHANGE_STATUS_LABEL, type ChangeStatus } from '@/lib/approvals'

const COLOR = {
  PENDING: 'warning',
  APPROVED: 'success',
  REJECTED: 'error',
  WITHDRAWN: 'default',
  CANCELLED: 'default',
} as const

/** Where a change stands (cms-guide.md §9.4 `content_changes.status`). */
export function ChangeStatusChip({ status }: { status: ChangeStatus }) {
  return (
    <Chip
      component="span"
      size="small"
      label={CHANGE_STATUS_LABEL[status]}
      color={COLOR[status]}
      variant={status === 'PENDING' ? 'outlined' : 'filled'}
    />
  )
}
