'use client'

import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import Stack from '@mui/material/Stack'
import Typography from '@mui/material/Typography'
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { NewPasswordFields } from '@/components/PasswordFields'
import { AuthCard, Loading } from '@/components/ui'
import { api, ApiError } from '@/lib/api/client'
import type { components } from '@/lib/api/schema'
import { describeError } from '@/lib/errors'
import { checkNewPassword, hasErrors, type NewPasswordErrors } from '@/lib/passwords'

type LinkInfo = components['schemas']['LinkInfoDto']

// cms-access-and-workflow.md §3 D: wording for 404 and 400.
const NOT_VALID = 'This link is not valid.'
const EXPIRED = 'This link has expired or was already used. Ask your admin for a new one.'

type State =
  | { step: 'checking' }
  | { step: 'invalid'; message: string }
  | { step: 'form'; info: LinkInfo; token: string }
  | { step: 'done'; info: LinkInfo }

// cms-access-and-workflow.md §3 D: Set password page, for invite and reset links.
export function SetPasswordForm() {
  const [state, setState] = useState<State>({ step: 'checking' })
  // In development React runs effects twice, and the second run would find
  // the address bar already cleaned.
  const started = useRef(false)

  useEffect(() => {
    if (started.current) return
    started.current = true
    // The link's token is a key to the account. It is read once, kept only in
    // memory, and taken out of the address bar at once so it doesn't linger in
    // history, bookmarks or a screen share.
    // §3 D: links carry it after `#`, which never reaches a server (so it can't
    // land in Vercel's or nginx's request logs); `?token=` is still read for
    // links sent before the backend moved to `#`.
    const fragment = new URLSearchParams(window.location.hash.slice(1))
    const query = new URLSearchParams(window.location.search)
    const token = fragment.get('token') ?? query.get('token')
    if (fragment.has('token') || query.has('token')) {
      window.history.replaceState(null, '', window.location.pathname)
    }

    checkLink(token).then(setState)
  }, [])

  if (state.step === 'checking') return <Loading fullPage />

  if (state.step === 'invalid') {
    return (
      <AuthCard title="Set your password">
        <Alert severity="error" sx={{ mb: 2 }}>
          {state.message}
        </Alert>
        <Button component={Link} href="/login">
          Go to login
        </Button>
      </AuthCard>
    )
  }

  if (state.step === 'done') {
    return (
      <AuthCard title="Password set">
        <Typography sx={{ mb: 3 }}>
          You can now log in as {state.info.email} with your new password.
        </Typography>
        <Button component={Link} href="/login" variant="contained">
          Go to login
        </Button>
      </AuthCard>
    )
  }

  return (
    <SetPasswordStep
      info={state.info}
      token={state.token}
      onDone={() => setState({ step: 'done', info: state.info })}
      onExpired={() => setState({ step: 'invalid', message: EXPIRED })}
    />
  )
}

function SetPasswordStep({
  info,
  token,
  onDone,
  onExpired,
}: {
  info: LinkInfo
  token: string
  onDone: () => void
  onExpired: () => void
}) {
  const [fieldErrors, setFieldErrors] = useState<NewPasswordErrors>({})
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  // §3 D: INVITE and RESET differ only in wording.
  const invite = info.purpose === 'INVITE'

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const newPassword = String(form.get('newPassword') ?? '')
    const errors = checkNewPassword(newPassword, String(form.get('confirm') ?? ''))
    setFieldErrors(errors)
    setError(null)
    if (hasErrors(errors)) return

    setBusy(true)
    try {
      await api.json('/api/auth/set-password', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ token, newPassword }),
      })
      onDone()
    } catch (caught) {
      setBusy(false)
      // §3 D: a 400 here means the link expired or was used meanwhile.
      if (caught instanceof ApiError && caught.status === 400) onExpired()
      else setError(describeError(caught))
    }
  }

  return (
    <AuthCard title={invite ? 'Welcome to the NID CMS' : 'Reset your password'}>
      <Typography sx={{ mb: 3 }}>
        Hello {info.name} ({info.email}), set your password.
      </Typography>
      <Stack component="form" spacing={2} onSubmit={onSubmit} noValidate>
        {error && <Alert severity="error">{error}</Alert>}
        {/* Lets password managers save the new password against the right account. */}
        <input type="hidden" name="username" autoComplete="username" value={info.email} />
        <NewPasswordFields errors={fieldErrors} autoFocus />
        <Button type="submit" variant="contained" size="large" loading={busy}>
          {invite ? 'Set password' : 'Set new password'}
        </Button>
      </Stack>
    </AuthCard>
  )
}

// §3 D step 1: who the link is for, or why it can't be used.
async function checkLink(token: string | null): Promise<State> {
  if (!token) return { step: 'invalid', message: NOT_VALID }
  try {
    const info = await api.json<LinkInfo>('/api/auth/link-info', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ token }),
    })
    return { step: 'form', info, token }
  } catch (error) {
    return { step: 'invalid', message: linkError(error) }
  }
}

function linkError(error: unknown): string {
  if (error instanceof ApiError && error.status === 404) return NOT_VALID
  if (error instanceof ApiError && error.status === 400) return EXPIRED
  return describeError(error) ?? NOT_VALID
}
