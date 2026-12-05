import Box from '@mui/material/Box'
import CircularProgress from '@mui/material/CircularProgress'

/** A spinner in place of content that is still loading. */
export function Loading({ fullPage = false }: { fullPage?: boolean }) {
  return (
    <Box
      role="status"
      aria-label="Loading"
      sx={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        py: 6,
        minHeight: fullPage ? '100vh' : undefined,
      }}
    >
      <CircularProgress />
    </Box>
  )
}
