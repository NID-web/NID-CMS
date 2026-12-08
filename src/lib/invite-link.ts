import type { components } from '@/lib/api/schema'

export type UserLink = components['schemas']['UserLinkDto']

/**
 * The link to share for an invite or reset. The backend builds it from its
 * CMS_BASE_URL; without that it returns only the token (url: null), and the
 * link points at this app's own set-password page (cms-access-and-workflow.md
 * §3 "Invite and password reset", screen H). The token goes after `#`, as in
 * the backend's own links, so it never reaches a server.
 */
export function inviteLinkUrl(link: Pick<UserLink, 'url' | 'token'>, origin: string): string {
  if (link.url) return link.url
  const url = new URL('/set-password', origin)
  url.hash = new URLSearchParams({ token: link.token }).toString()
  return url.toString()
}

/** How long each kind of link lasts, as the backend sets it (§3; CreateUserLinkDto). */
export const LINK_LIFETIME: Record<UserLink['purpose'], string> = {
  INVITE: '3 days',
  RESET: '1 hour',
}
