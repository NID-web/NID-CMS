import ArrowBack from '@mui/icons-material/ArrowBack'
import Button from '@mui/material/Button'
import NextLink from 'next/link'

export function BackToRoles() {
  return (
    <Button component={NextLink} href="/roles" startIcon={<ArrowBack />} sx={{ mb: 2, ml: -1 }}>
      All roles
    </Button>
  )
}
