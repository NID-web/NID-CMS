'use client'

import CssBaseline from '@mui/material/CssBaseline'
import { ThemeProvider } from '@mui/material/styles'
import {
  focusManager,
  MutationCache,
  QueryCache,
  QueryClient,
  QueryClientProvider,
} from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { Snackbars } from '@/components/ui'
import { api, ApiError, fetchMe, ME_QUERY_KEY, SessionExpiredError } from '@/lib/api/client'
import { describeError } from '@/lib/errors'
import { notify } from '@/lib/notify'
import theme from '@/theme'

function showError(error: unknown) {
  const message = describeError(error)
  if (message) notify(message, 'error')
}

declare module '@tanstack/react-query' {
  interface Register {
    mutationMeta: {
      /** The screen shows this mutation's errors itself; no snackbar. */
      inlineErrors?: boolean
    }
  }
}

function makeQueryClient() {
  return new QueryClient({
    // The one global place failures become messages (describeError). A failed
    // first load is shown inline by its screen, so only a failed background
    // refetch of data already on screen gets a snackbar here.
    queryCache: new QueryCache({
      onError: (error, query) => {
        if (query.state.data !== undefined) showError(error)
      },
    }),
    mutationCache: new MutationCache({
      onError: (error, _variables, _context, mutation) => {
        if (!mutation.meta?.inlineErrors) showError(error)
      },
    }),
    defaultOptions: {
      queries: {
        // A refusal or an ended session won't change on retry; only a server
        // or network hiccup might.
        retry: (failureCount, error) => {
          if (error instanceof SessionExpiredError) return false
          if (error instanceof ApiError && error.status < 500) return false
          return failureCount < 2
        },
      },
    },
  })
}

export default function Providers({ children }: { children: React.ReactNode }) {
  // One client per browser session; created in state so a re-render never
  // replaces it and drops the cache.
  const [queryClient] = useState(makeQueryClient)

  // In an effect, not at render: the api client is module state, and on the
  // server it would be shared between requests.
  useEffect(() => {
    api.setSessionHooks({
      onSessionEnded: () => queryClient.clear(),
      // cms-access-and-workflow.md §3 G: a cached /auth/me is enough to tell
      // a refusal from a pending password change.
      loadMe: () =>
        queryClient.fetchQuery({ queryKey: ME_QUERY_KEY, queryFn: fetchMe, staleTime: Infinity }),
    })
  }, [queryClient])

  // TanStack Query refetches on visibilitychange only, which never fires when
  // someone moves between two browser windows that are both on screen (say,
  // two admins' sessions side by side). Window focus covers that.
  useEffect(() => {
    focusManager.setEventListener((onFocus) => {
      const listener = () => onFocus()
      window.addEventListener('visibilitychange', listener)
      window.addEventListener('focus', listener)
      return () => {
        window.removeEventListener('visibilitychange', listener)
        window.removeEventListener('focus', listener)
      }
    })
  }, [])

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider theme={theme}>
        <CssBaseline />
        {children}
        <Snackbars />
      </ThemeProvider>
    </QueryClientProvider>
  )
}
