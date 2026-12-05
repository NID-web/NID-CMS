'use client'

// TEMPORARY: removed in prompt 3. Exercises the session layer by hand. The
// credentials are typed in each time and never stored or committed.

import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import Container from '@mui/material/Container'
import Stack from '@mui/material/Stack'
import TextField from '@mui/material/TextField'
import Typography from '@mui/material/Typography'
import { useEffect, useState } from 'react'
import { api } from '@/lib/api/client'
import { parseAccessExpiry } from '@/lib/session-cookies'

type Entry = { at: string; label: string; result: string }

export default function SessionTester() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [log, setLog] = useState<Entry[]>([])
  const [expiry, setExpiry] = useState<{ at: number; secondsLeft: number } | null>(null)

  useEffect(() => {
    const tick = () => {
      const at = parseAccessExpiry(document.cookie)
      setExpiry(at === null ? null : { at, secondsLeft: Math.round((at - Date.now()) / 1000) })
    }
    tick()
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [])

  async function run(label: string, call: () => Promise<Response>) {
    let result: string
    try {
      const res = await call()
      const text = await res.text()
      result = `${res.status} ${text.slice(0, 2000)}`
    } catch (error) {
      result = error instanceof Error ? `${error.name}: ${error.message}` : String(error)
    }
    setLog((entries) => [{ at: new Date().toLocaleTimeString(), label, result }, ...entries])
  }

  const post = (body?: unknown): RequestInit => ({
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })

  return (
    <Container component="main" maxWidth="md" sx={{ py: 4 }}>
      <Typography variant="h4" component="h1" gutterBottom>
        Session test
      </Typography>
      <Alert severity="warning" sx={{ mb: 3 }}>
        Development only. Removed once the real screens exist.
      </Alert>

      <Stack
        component="form"
        direction="row"
        spacing={2}
        sx={{ mb: 2 }}
        onSubmit={(event) => {
          event.preventDefault()
          void run('POST /api/auth/login', () =>
            api.fetch('/api/auth/login', post({ email, password })),
          )
        }}
      >
        <TextField
          label="Email"
          size="small"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          autoComplete="username"
        />
        <TextField
          label="Password"
          size="small"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="current-password"
        />
        <Button type="submit" variant="contained">
          Log in
        </Button>
      </Stack>

      <Stack direction="row" spacing={1} sx={{ mb: 2, flexWrap: 'wrap', gap: 1 }}>
        <Button
          variant="outlined"
          onClick={() => run('GET /api/auth/me', () => api.fetch('/api/auth/me'))}
        >
          /auth/me
        </Button>
        <Button
          variant="outlined"
          onClick={() =>
            run('GET /api/backend/cms/roles', () => api.fetch('/api/backend/cms/roles'))
          }
        >
          /cms/roles
        </Button>
        <Button
          variant="outlined"
          onClick={() =>
            run('Five parallel /cms/roles', async () => {
              const all = await Promise.all(
                Array.from({ length: 5 }, () => api.fetch('/api/backend/cms/roles')),
              )
              return new Response(all.map((r) => r.status).join(', '))
            })
          }
        >
          5 × /cms/roles
        </Button>
        <Button
          variant="outlined"
          color="warning"
          onClick={() =>
            run('Expire access token', () => api.fetch('/api/dev/expire-access', post()))
          }
        >
          Force-expire access token
        </Button>
        <Button
          variant="outlined"
          color="error"
          onClick={() => run('POST /api/auth/logout', () => api.fetch('/api/auth/logout', post()))}
        >
          Log out
        </Button>
      </Stack>

      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        nid_at_exp:{' '}
        {expiry === null
          ? 'none'
          : `${new Date(expiry.at).toLocaleTimeString()} (${expiry.secondsLeft}s)`}
      </Typography>

      <Stack spacing={1}>
        {log.map((entry, i) => (
          <Typography
            key={log.length - i}
            component="pre"
            variant="body2"
            sx={{ m: 0, whiteSpace: 'pre-wrap', wordBreak: 'break-all' }}
          >
            [{entry.at}] {entry.label} → {entry.result}
          </Typography>
        ))}
      </Stack>
    </Container>
  )
}
