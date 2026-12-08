'use client'

import Button from '@mui/material/Button'
import { Notice, PageHeader } from '@/components/ui'

// A screen that crashed while rendering. The shell around it stays usable.
export default function ScreenError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <>
      <PageHeader title="Something went wrong" />
      <Notice severity="error">
        This screen hit an unexpected problem. Try again, or reload the page.
      </Notice>
      <Button variant="contained" onClick={() => retry()}>
        Try again
      </Button>
    </>
  )
}
