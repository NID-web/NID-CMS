import { SessionProvider } from '@/components/session'
import { AppShell } from '@/components/shell/AppShell'

// Every screen here needs a session. proxy.ts has already sent visitors
// without a session cookie to /login; SessionProvider loads who they are.
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <SessionProvider>
      <AppShell>{children}</AppShell>
    </SessionProvider>
  )
}
