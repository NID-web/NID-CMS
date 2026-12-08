import Stack from '@mui/material/Stack'

/** A row of filters and actions above a list. Wraps on narrow screens. */
export function ActionBand({ children }: { children: React.ReactNode }) {
  return (
    <Stack
      direction="row"
      useFlexGap
      spacing={1.5}
      sx={{ flexWrap: 'wrap', alignItems: 'center', mb: 2 }}
    >
      {children}
    </Stack>
  )
}
