'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { ConfirmDialog } from '@/components/ui'

/**
 * Asks before leaving a form with unsaved changes: the browser's own prompt
 * when the tab closes or reloads, and a dialog when a link inside the app is
 * clicked (the App Router has no navigation event to cancel, so the click is
 * caught before Next's Link sees it).
 */
export function useLeaveGuard(active: boolean) {
  const router = useRouter()
  const [pending, setPending] = useState<string | null>(null)

  useEffect(() => {
    if (!active) return
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault()
    }
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0) return
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
      const anchor = (event.target as Element | null)?.closest?.(
        'a[href]',
      ) as HTMLAnchorElement | null
      if (!anchor || anchor.target === '_blank' || anchor.hasAttribute('download')) return
      const url = new URL(anchor.href, window.location.href)
      if (url.origin !== window.location.origin) return
      if (url.pathname === window.location.pathname && url.search === window.location.search) return
      event.preventDefault()
      // Several forms on one screen (a user's details and roles, each site
      // setting) each have a guard: the first one asks, the rest stay quiet.
      event.stopImmediatePropagation()
      setPending(`${url.pathname}${url.search}${url.hash}`)
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    document.addEventListener('click', onClick, true)
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload)
      document.removeEventListener('click', onClick, true)
    }
  }, [active])

  const dialog = (
    <ConfirmDialog
      open={pending !== null}
      title="Leave without saving?"
      confirmLabel="Leave"
      destructive
      onClose={() => setPending(null)}
      onConfirm={() => {
        const to = pending
        setPending(null)
        if (to) router.push(to)
      }}
    >
      Your changes here haven’t been saved. If you leave, they are lost.
    </ConfirmDialog>
  )
  return dialog
}
