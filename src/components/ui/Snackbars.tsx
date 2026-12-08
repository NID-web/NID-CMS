'use client'

import Alert from '@mui/material/Alert'
import Snackbar from '@mui/material/Snackbar'
import { useSyncExternalStore } from 'react'
import { notifications } from '@/lib/notify'

/** Shows the notices raised with notify(), one at a time. */
export function Snackbars() {
  const notice = useSyncExternalStore(
    notifications.subscribe,
    notifications.current,
    () => undefined,
  )
  if (!notice) return null
  const close = () => notifications.dismiss(notice.id)
  return (
    <Snackbar
      key={notice.id}
      open
      onClose={(_, reason) => reason !== 'clickaway' && close()}
      autoHideDuration={notice.severity === 'error' ? 8000 : 4000}
      anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
    >
      <Alert severity={notice.severity} variant="filled" onClose={close} sx={{ width: '100%' }}>
        {notice.message}
      </Alert>
    </Snackbar>
  )
}
