'use client'

import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import Stack from '@mui/material/Stack'
import TextField from '@mui/material/TextField'
import Typography from '@mui/material/Typography'
import { useQueryClient } from '@tanstack/react-query'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { CHANGE_PASSWORD_PATH } from '@/components/session'
import { AuthCard } from '@/components/ui'
import { api, ApiError, bodyMessage } from '@/lib/api/client'
import { describeError } from '@/lib/errors'
import { safeNextPath } from '@/lib/next-path'

// cms-access-and-workflow.md §3 A: Login page.
export function LoginForm({ next }: { next?: string }) {
  const router = useRouter()
  const queryClient = useQueryClient()
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    setBusy(true)
    setError(null)
    try {
      const { mustChangePassword } = await api.json<{ mustChangePassword: boolean }>(
        '/api/auth/login',
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ email: form.get('email'), password: form.get('password') }),
        },
      )
      // Whatever was cached belonged to the previous session, if any.
      queryClient.clear()
      // §3 A: a temporary password goes straight to screen C.
      router.replace(mustChangePassword ? CHANGE_PASSWORD_PATH : safeNextPath(next))
    } catch (caught) {
      setError(loginError(caught))
      setBusy(false)
    }
  }

  return (
    <AuthCard title="Log in">
      <Stack component="form" spacing={2} onSubmit={onSubmit} noValidate>
        {error && <Alert severity="error">{error}</Alert>}
        <TextField
          name="email"
          label="Email"
          type="email"
          autoComplete="username"
          required
          autoFocus
          fullWidth
        />
        <TextField
          name="password"
          label="Password"
          type="password"
          autoComplete="current-password"
          required
          fullWidth
        />
        <Button type="submit" variant="contained" size="large" loading={busy}>
          Log in
        </Button>
        {/* §3: no self-service reset until the backend can send email. */}
        <Typography variant="body2" color="text.secondary">
          Forgot your password? Contact your admin.
        </Typography>
      </Stack>
    </AuthCard>
  )
}

function loginError(error: unknown): string {
  if (error instanceof ApiError && error.status === 401) {
    // §3 A: the same 401 covers a deactivated account, so the backend's own
    // message wins when it gives one.
    const message = bodyMessage(error.body)
    return message && message !== 'Unauthorized' ? message : 'Invalid email or password'
  }
  return describeError(error) ?? 'Could not log in. Try again.'
}
