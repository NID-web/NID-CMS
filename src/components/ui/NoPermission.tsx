import LockOutlined from '@mui/icons-material/LockOutlined'
import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import { NO_PERMISSION } from '@/lib/errors'

/**
 * Shown in place of a screen the user can't use (cms-access-and-workflow.md
 * §3 G). A screen, not a redirect, so it can never bounce in a loop.
 */
export function NoPermission() {
  return (
    <Box sx={{ textAlign: 'center', py: 8 }}>
      <LockOutlined color="disabled" sx={{ fontSize: 48, mb: 2 }} />
      <Typography variant="h5" component="h1" gutterBottom>
        {NO_PERMISSION}
      </Typography>
      <Typography color="text.secondary">
        Ask your admin if you need access to this part of the CMS.
      </Typography>
    </Box>
  )
}
