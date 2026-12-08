import Chip from '@mui/material/Chip'
import { STATUS_LABEL, type UserStatus } from '@/lib/users'

const COLOR = { ACTIVE: 'success', INACTIVE: 'default', LOCKED: 'warning' } as const

export function StatusChip({ status }: { status: UserStatus }) {
  return (
    <Chip
      label={STATUS_LABEL[status]}
      color={COLOR[status]}
      size="small"
      variant={status === 'ACTIVE' ? 'outlined' : 'filled'}
    />
  )
}
