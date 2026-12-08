'use client'

import Pagination from '@mui/material/Pagination'
import Stack from '@mui/material/Stack'
import Typography from '@mui/material/Typography'

/** "21–40 of 95" and page buttons, under a list. Pages count from 1. */
export function Pager({
  page,
  pageSize,
  total,
  onPageChange,
}: {
  page: number
  pageSize: number
  total: number
  onPageChange: (page: number) => void
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize))
  const first = total === 0 ? 0 : (page - 1) * pageSize + 1
  const last = Math.min(total, page * pageSize)
  return (
    <Stack
      direction="row"
      spacing={2}
      sx={{ alignItems: 'center', justifyContent: 'space-between', mt: 2 }}
    >
      <Typography variant="body2" color="text.secondary">
        {first}–{last} of {total}
      </Typography>
      {pages > 1 && (
        <Pagination count={pages} page={page} onChange={(_, next) => onPageChange(next)} />
      )}
    </Stack>
  )
}
