'use client'

import { createTheme } from '@mui/material/styles'

// The one theme for the whole CMS. Ragya's look is not a requirement
// (docs/RAGYA-REUSE.md); this is MUI's default with the font wired to next/font.
const theme = createTheme({
  cssVariables: true,
  typography: {
    fontFamily: 'var(--font-roboto)',
  },
})

export default theme
