'use client'

import Chip from '@mui/material/Chip'
import Stack from '@mui/material/Stack'
import { useApprovalCounts } from '@/app/(app)/approvals/queries'

/**
 * cms-access-and-workflow.md §5.5: the menu's count badges, from
 * GET /cms/approvals/counts (asked on focus and every minute): changes
 * waiting for this user's approval, and their own results not seen yet.
 */
export function ApprovalBadges() {
  const counts = useApprovalCounts()
  const toApprove = counts.data?.toApprove ?? 0
  const results = counts.data?.myUnseenResults ?? 0
  if (!toApprove && !results) return null
  return (
    <Stack direction="row" spacing={0.5} sx={{ ml: 1 }}>
      {toApprove > 0 && (
        <Chip
          size="small"
          color="primary"
          label={toApprove}
          aria-label={`${toApprove} to approve`}
          title={`${toApprove} waiting for your approval`}
        />
      )}
      {results > 0 && (
        <Chip
          size="small"
          color="secondary"
          variant="outlined"
          label={results}
          aria-label={`${results} new results`}
          title={`${results} of your changes decided since you last looked`}
        />
      )}
    </Stack>
  )
}
