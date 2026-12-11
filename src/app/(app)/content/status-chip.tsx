import Chip from '@mui/material/Chip'
import { STATUS_LABEL, type ContentStatus } from '@/lib/content-list'

// cms-guide.md §3.1: only PUBLISHED is on the website, so it alone is green.
const COLOR = {
  DRAFT: 'default',
  PUBLISHED: 'success',
  UNPUBLISHED: 'warning',
  ARCHIVED: 'default',
} as const

export function ContentStatusChip({ status }: { status: ContentStatus }) {
  return (
    <Chip
      // A span, so it can sit inside a line of text (the edit screen's subtitle).
      component="span"
      label={STATUS_LABEL[status]}
      color={COLOR[status]}
      size="small"
      variant={status === 'PUBLISHED' ? 'filled' : 'outlined'}
    />
  )
}
