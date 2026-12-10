'use client'

import { useEffect, useRef, useState } from 'react'

const SEARCH_DELAY_MS = 300

/**
 * A search box that answers as you type while `commit` (and so the request)
 * follows a moment later. When `committed` moves under it (Back, "Clear"), the
 * box follows, but not when the change is what this box just sent: by then
 * the box may hold more letters, which must not be overwritten. The same
 * pattern as the item list's search (content/[type]/screen.tsx).
 */
export function useSearchBox(committed: string, commit: (value: string) => void) {
  const [input, setInput] = useState(committed)
  const [seen, setSeen] = useState(committed)
  const [sent, setSent] = useState<string | null>(null)
  if (committed !== seen) {
    setSeen(committed)
    if (committed === sent) setSent(null)
    else setInput(committed)
  }

  // The latest commit, so a timer started before another filter changed
  // never sends the older filter back.
  const commitRef = useRef(commit)
  useEffect(() => {
    commitRef.current = commit
  })

  useEffect(() => {
    if (input === committed) return
    const timer = setTimeout(() => {
      setSent(input)
      commitRef.current(input)
    }, SEARCH_DELAY_MS)
    return () => clearTimeout(timer)
  }, [input, committed])

  return [input, setInput] as const
}
