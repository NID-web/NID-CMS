import AccountTreeOutlined from '@mui/icons-material/AccountTreeOutlined'
import ApartmentOutlined from '@mui/icons-material/ApartmentOutlined'
import FactCheckOutlined from '@mui/icons-material/FactCheckOutlined'
import ToggleOnOutlined from '@mui/icons-material/ToggleOnOutlined'
import DashboardOutlined from '@mui/icons-material/DashboardOutlined'
import GroupOutlined from '@mui/icons-material/GroupOutlined'
import LocalOfferOutlined from '@mui/icons-material/LocalOfferOutlined'
import PhotoLibraryOutlined from '@mui/icons-material/PhotoLibraryOutlined'
import ShieldOutlined from '@mui/icons-material/ShieldOutlined'
import TuneOutlined from '@mui/icons-material/TuneOutlined'
import type SvgIcon from '@mui/material/SvgIcon'
import type { Me } from '@/lib/api/client'
import { can, type AnyPermission } from '@/lib/access'
import { ROLES_READ_PERMISSIONS } from '@/lib/roles'

export interface NavItem {
  label: string
  href: string
  icon: typeof SvgIcon
  /** Needed to see the item (any one of them); none means every logged-in user. */
  permission?: AnyPermission
  /** Only a Super Admin sees it (the backend allows only them). */
  superAdminOnly?: boolean
  /** Shows the approval counts beside it (cms-access-and-workflow.md §5.5). */
  approvalBadges?: boolean
  /** Where it sits: above the Content group, or under Administration below it. */
  group: 'main' | 'admin'
}

// cms-access-and-workflow.md §3 B: show "Users" only with users.manage, and
// so on. The screens behind them are guarded too, and the backend checks
// every call.
export const NAV_ITEMS: readonly NavItem[] = [
  { label: 'Dashboard', href: '/', icon: DashboardOutlined, group: 'main' },
  // cms-permissions.md: browsing the library needs only a CMS login.
  { label: 'Media', href: '/media', icon: PhotoLibraryOutlined, group: 'main' },
  // cms-guide.md §9.3: everyone has "My changes"; approvers also "To approve".
  {
    label: 'Approvals',
    href: '/approvals',
    icon: FactCheckOutlined,
    group: 'main',
    approvalBadges: true,
  },
  // cms-guide.md §10: the screens for what isn't a page, each behind its own
  // permission (today only Web Admin and Super Admin have them).
  {
    label: 'Menus',
    href: '/menus',
    icon: AccountTreeOutlined,
    permission: 'navigation.manage',
    group: 'admin',
  },
  { label: 'Site', href: '/site', icon: TuneOutlined, permission: 'site.manage', group: 'admin' },
  {
    label: 'Tags',
    href: '/tags',
    icon: LocalOfferOutlined,
    permission: 'taxonomies.manage',
    group: 'admin',
  },
  {
    label: 'Users',
    href: '/users',
    icon: GroupOutlined,
    permission: 'users.manage',
    group: 'admin',
  },
  // users.manage may read roles too, so they see the list read-only.
  {
    label: 'Roles',
    href: '/roles',
    icon: ShieldOutlined,
    permission: ROLES_READ_PERMISSIONS,
    group: 'admin',
  },
  // Everyone may list departments; editing needs departments.manage.
  { label: 'Departments', href: '/departments', icon: ApartmentOutlined, group: 'admin' },
  // cms-access-and-workflow.md §5.3: only a Super Admin changes the switch.
  {
    label: 'Approval setting',
    href: '/settings/approval',
    icon: ToggleOnOutlined,
    group: 'admin',
    superAdminOnly: true,
  },
]

export function navItemsFor(me: Me): NavItem[] {
  return NAV_ITEMS.filter(
    (item) =>
      (!item.superAdminOnly || me.isSuperAdmin) && (!item.permission || can(me, item.permission)),
  )
}

export function isActive(item: Pick<NavItem, 'href'>, pathname: string) {
  return item.href === '/'
    ? pathname === '/'
    : pathname === item.href || pathname.startsWith(`${item.href}/`)
}

/** A content type's list. Keys are the backend's (`news`, `static`…), safe in a path. */
export const contentTypeHref = (key: string) => `/content/${encodeURIComponent(key)}`
