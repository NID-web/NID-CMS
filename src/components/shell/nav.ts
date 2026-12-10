import ApartmentOutlined from '@mui/icons-material/ApartmentOutlined'
import DashboardOutlined from '@mui/icons-material/DashboardOutlined'
import GroupOutlined from '@mui/icons-material/GroupOutlined'
import PhotoLibraryOutlined from '@mui/icons-material/PhotoLibraryOutlined'
import ShieldOutlined from '@mui/icons-material/ShieldOutlined'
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
]

export function navItemsFor(me: Me): NavItem[] {
  return NAV_ITEMS.filter((item) => !item.permission || can(me, item.permission))
}

export function isActive(item: Pick<NavItem, 'href'>, pathname: string) {
  return item.href === '/'
    ? pathname === '/'
    : pathname === item.href || pathname.startsWith(`${item.href}/`)
}

/** A content type's list. Keys are the backend's (`news`, `static`…), safe in a path. */
export const contentTypeHref = (key: string) => `/content/${encodeURIComponent(key)}`
