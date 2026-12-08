import type { Me } from '@/lib/api/client'

/** One permission code, or several of which any one will do (as the backend's @CmsAuth). */
export type AnyPermission = string | readonly string[]

/**
 * Whether to show something to this user. For display only: the backend
 * checks every call, and a hidden button is not protection (CLAUDE.md). A
 * Super Admin passes every check, as the backend's guard does
 * (cms-access-and-workflow.md §3 B).
 */
export function can(me: Me | null | undefined, permission: AnyPermission): boolean {
  if (!me) return false
  const anyOf: readonly string[] = typeof permission === 'string' ? [permission] : permission
  return me.isSuperAdmin || anyOf.some((code) => me.permissions.includes(code))
}
