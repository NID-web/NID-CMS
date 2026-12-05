import Container from '@mui/material/Container'
import Typography from '@mui/material/Typography'

export default function Home() {
  return (
    <Container component="main" maxWidth="sm" sx={{ py: 8 }}>
      <Typography variant="h3" component="h1" gutterBottom>
        NID CMS
      </Typography>
      <Typography color="text.secondary">
        The content management system for the National Institute of Design website.
      </Typography>
    </Container>
  )
}
