import { notFound } from 'next/navigation'
import SessionTester from './session-tester'

// TEMPORARY: a hand test of the session layer, removed in prompt 3.
export default function DevSessionPage() {
  if (process.env.NODE_ENV === 'production') notFound()
  return <SessionTester />
}
