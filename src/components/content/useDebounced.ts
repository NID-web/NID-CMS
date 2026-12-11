'use client'

import { useEffect, useState } from 'react'

/** `value`, once it has stopped changing for `delay` ms: a picker searches as you pause. */
export function useDebounced<T>(value: T, delay: number): T {
  const [settled, setSettled] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), delay)
    return () => clearTimeout(timer)
  }, [value, delay])
  return settled
}
