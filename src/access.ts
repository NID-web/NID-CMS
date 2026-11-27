import type { Access, FieldAccess, PayloadRequest } from 'payload'

// Three roles. Who holds which is still open (docs/PROPOSAL.md §6.2); the
// split below is the starting point:
//   editor     writes drafts of content and uploads media
//   publisher  also publishes, unpublishes and deletes
//   admin      also manages users, navigation and site settings
export const ROLES = ['editor', 'publisher', 'admin'] as const
export type Role = (typeof ROLES)[number]

const RANK: Record<Role, number> = { editor: 1, publisher: 2, admin: 3 }

export function roleOf(req: PayloadRequest): Role | null {
  const role = (req.user as { role?: Role } | null)?.role
  return role && role in RANK ? role : null
}

export const atLeast = (req: PayloadRequest, role: Role) => {
  const mine = roleOf(req)
  return mine !== null && RANK[mine] >= RANK[role]
}

export const signedIn: Access = ({ req }) => Boolean(req.user)
export const publishers: Access = ({ req }) => atLeast(req, 'publisher')
export const admins: Access = ({ req }) => atLeast(req, 'admin')
export const adminField: FieldAccess = ({ req }) => atLeast(req, 'admin')

/** The /public routes read with overrideAccess and a published-only filter, so
 *  Payload's own REST read stays closed to the public: anything reachable
 *  without signing in is exactly what src/wire serialises. */
export const staffRead: Access = signedIn
