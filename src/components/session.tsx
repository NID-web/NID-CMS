'use client'

import Button from '@mui/material/Button'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { usePathname, useRouter } from 'next/navigation'
import { createContext, useContext, useEffect } from 'react'
import { fetchMe, ME_QUERY_KEY, SessionExpiredError, type Me } from '@/lib/api/client'
import { can, type AnyPermission } from '@/lib/access'
import { describeError } from '@/lib/errors'
import { AuthCard, Loading, NoPermission, Notice } from '@/components/ui'

const SessionContext = createContext<Me | null>(null)

export const CHANGE_PASSWORD_PATH = '/change-password'

/**
 * cms-access-and-workflow.md §3 B: every logged-in screen starts from
 * GET /auth/me. Nothing renders until it answers, and while mustChangePassword
 * is true the only screen is change-password (§3 C), since every other CMS
 * call would be refused with 403.
 */
export function SessionProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const router = useRouter()
  const { data: me, error, refetch } = useQuery({ queryKey: ME_QUERY_KEY, queryFn: fetchMe })
  const mustChange = me?.mustChangePassword === true && pathname !== CHANGE_PASSWORD_PATH

  useEffect(() => {
    if (mustChange) router.replace(CHANGE_PASSWORD_PATH)
  }, [mustChange, router])

  if (me && !mustChange) {
    return <SessionContext.Provider value={me}>{children}</SessionContext.Provider>
  }
  // A failed /auth/me: an ended session has already sent the browser to
  // /login; anything else (server down, network) gets a way to try again.
  if (error && !(error instanceof SessionExpiredError)) {
    return (
      <AuthCard title="Couldn't open the CMS">
        <Notice severity="error">{describeError(error)}</Notice>
        <Button variant="contained" onClick={() => refetch()}>
          Try again
        </Button>
      </AuthCard>
    )
  }
  return <Loading fullPage />
}

/** The logged-in user. Only inside SessionProvider. */
export function useMe(): Me {
  const me = useContext(SessionContext)
  if (!me) throw new Error('useMe() needs a SessionProvider above it.')
  return me
}

/** Refetches /auth/me, e.g. after a password change. */
export function useReloadMe() {
  const queryClient = useQueryClient()
  return () => queryClient.fetchQuery({ queryKey: ME_QUERY_KEY, queryFn: fetchMe, staleTime: 0 })
}

/** Renders its children only if the user has `permission`. Display only (lib/access.ts). */
export function Can({
  permission,
  children,
  fallback = null,
}: {
  permission: AnyPermission
  children: React.ReactNode
  fallback?: React.ReactNode
}) {
  return can(useMe(), permission) ? children : fallback
}

/**
 * Guards a screen: users without `permission` see "You don't have permission"
 * in its place. Display only; the backend refuses the screen's calls anyway.
 */
export function requirePermission<P extends object>(
  permission: AnyPermission,
  Screen: React.ComponentType<P>,
) {
  function Guarded(props: P) {
    return can(useMe(), permission) ? <Screen {...props} /> : <NoPermission />
  }
  Guarded.displayName = `requirePermission(${Screen.displayName ?? Screen.name})`
  return Guarded
}
