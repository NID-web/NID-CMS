import type { Me } from '@/lib/api/client'

/**
 * Whether to show something to this user. For display only: the backend
 * checks every call, and a hidden button is not protection (CLAUDE.md). A
 * Super Admin passes every check, as the backend's guard does
 * (cms-access-and-workflow.md §3 B).
 */
export function can(me: Me | null | undefined, permission: string): boolean {
  if (!me) return false
  return me.isSuperAdmin || me.permissions.includes(permission)
}
