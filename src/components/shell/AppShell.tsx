'use client'

import KeyOutlined from '@mui/icons-material/KeyOutlined'
import LogoutOutlined from '@mui/icons-material/LogoutOutlined'
import MenuIcon from '@mui/icons-material/Menu'
import AppBar from '@mui/material/AppBar'
import Avatar from '@mui/material/Avatar'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Divider from '@mui/material/Divider'
import Drawer from '@mui/material/Drawer'
import IconButton from '@mui/material/IconButton'
import List from '@mui/material/List'
import ListItemButton from '@mui/material/ListItemButton'
import ListItemIcon from '@mui/material/ListItemIcon'
import ListItemText from '@mui/material/ListItemText'
import ListSubheader from '@mui/material/ListSubheader'
import Menu from '@mui/material/Menu'
import MenuItem from '@mui/material/MenuItem'
import Toolbar from '@mui/material/Toolbar'
import Typography from '@mui/material/Typography'
import { useQueryClient } from '@tanstack/react-query'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useState } from 'react'
import { CHANGE_PASSWORD_PATH, useMe } from '@/components/session'
import { api, NetworkError } from '@/lib/api/client'
import { notify } from '@/lib/notify'
import { ApprovalBadges } from './ApprovalBadges'
import { ContentNav } from './ContentNav'
import { isActive, navItemsFor, type NavItem } from './nav'

const DRAWER_WIDTH = 240

/** The frame of every logged-in screen: top bar, navigation, content. */
export function AppShell({ children }: { children: React.ReactNode }) {
  const me = useMe()
  const pathname = usePathname()
  const [mobileOpen, setMobileOpen] = useState(false)
  // §3 B–C: with a password change pending there is nowhere else to go, so
  // no navigation is offered.
  const showNav = !me.mustChangePassword

  const items = navItemsFor(me)
  const closeMobile = () => setMobileOpen(false)
  const navLinks = (group: NavItem['group']) =>
    items
      .filter((item) => item.group === group)
      .map((item) => (
        <ListItemButton
          key={item.href}
          component={Link}
          href={item.href}
          selected={isActive(item, pathname)}
          onClick={closeMobile}
        >
          <ListItemIcon>
            <item.icon />
          </ListItemIcon>
          <ListItemText primary={item.label} />
          {item.approvalBadges && <ApprovalBadges />}
        </ListItemButton>
      ))

  const nav = (
    <>
      <Toolbar />
      <Box component="nav" aria-label="Main" sx={{ overflowY: 'auto', pb: 2 }}>
        <List>{navLinks('main')}</List>
        <ContentNav pathname={pathname} onNavigate={closeMobile} />
        <List
          aria-labelledby="nav-admin"
          subheader={
            <ListSubheader id="nav-admin" disableSticky>
              Administration
            </ListSubheader>
          }
        >
          {navLinks('admin')}
        </List>
      </Box>
    </>
  )

  return (
    <Box sx={{ display: 'flex', minHeight: '100vh' }}>
      <AppBar position="fixed" sx={{ zIndex: (theme) => theme.zIndex.drawer + 1 }}>
        <Toolbar>
          {showNav && (
            <IconButton
              color="inherit"
              edge="start"
              aria-label="Open navigation"
              onClick={() => setMobileOpen(true)}
              sx={{ mr: 1, display: { md: 'none' } }}
            >
              <MenuIcon />
            </IconButton>
          )}
          <Typography variant="h6" component="div" sx={{ flexGrow: 1 }}>
            NID CMS
          </Typography>
          <UserMenu />
        </Toolbar>
      </AppBar>

      {showNav && (
        <Box component="aside" sx={{ width: { md: DRAWER_WIDTH }, flexShrink: { md: 0 } }}>
          <Drawer
            variant="temporary"
            open={mobileOpen}
            onClose={() => setMobileOpen(false)}
            sx={{
              display: { xs: 'block', md: 'none' },
              '& .MuiDrawer-paper': { width: DRAWER_WIDTH },
            }}
          >
            {nav}
          </Drawer>
          <Drawer
            variant="permanent"
            open
            sx={{
              display: { xs: 'none', md: 'block' },
              '& .MuiDrawer-paper': { width: DRAWER_WIDTH, boxSizing: 'border-box' },
            }}
          >
            {nav}
          </Drawer>
        </Box>
      )}

      <Box component="main" sx={{ flexGrow: 1, minWidth: 0, p: { xs: 2, sm: 3 } }}>
        <Toolbar />
        {children}
      </Box>
    </Box>
  )
}

function UserMenu() {
  const me = useMe()
  const queryClient = useQueryClient()
  const [anchor, setAnchor] = useState<HTMLElement | null>(null)
  const [leaving, setLeaving] = useState(false)

  // cms-access-and-workflow.md §3 F. The logout handler always clears the
  // cookies, whatever the backend says; only an unreachable CMS server stops it.
  async function logOut() {
    setAnchor(null)
    setLeaving(true)
    try {
      // §3 E: a refresh in flight (here or in another tab) finishes first.
      await api.whenNotRefreshing(() => api.fetch('/api/auth/logout', { method: 'POST' }))
    } catch (error) {
      if (error instanceof NetworkError) {
        notify(error.message, 'error')
        setLeaving(false)
        return
      }
    }
    queryClient.clear()
    // A full page load, so nothing of this user's session stays in memory. No
    // refresh can be cut off by it: the cookies are gone, so none can start.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign('/login')
  }

  return (
    <>
      <Button
        color="inherit"
        onClick={(event) => setAnchor(event.currentTarget)}
        disabled={leaving}
        aria-haspopup="menu"
        aria-label={`Account: ${me.name}`}
        sx={{ textTransform: 'none', gap: 1 }}
      >
        <Avatar sx={{ width: 32, height: 32, fontSize: 14, bgcolor: 'primary.dark' }}>
          {initials(me.name)}
        </Avatar>
        <Box component="span" sx={{ display: { xs: 'none', sm: 'inline' } }}>
          {me.name}
        </Box>
      </Button>
      <Menu
        anchorEl={anchor}
        open={anchor !== null}
        onClose={() => setAnchor(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
      >
        <Box sx={{ px: 2, py: 1 }}>
          <Typography variant="subtitle2">{me.name}</Typography>
          <Typography variant="body2" color="text.secondary">
            {me.email}
          </Typography>
        </Box>
        <Divider />
        <MenuItem component={Link} href={CHANGE_PASSWORD_PATH} onClick={() => setAnchor(null)}>
          <ListItemIcon>
            <KeyOutlined fontSize="small" />
          </ListItemIcon>
          Change password
        </MenuItem>
        <MenuItem onClick={logOut}>
          <ListItemIcon>
            <LogoutOutlined fontSize="small" />
          </ListItemIcon>
          Log out
        </MenuItem>
      </Menu>
    </>
  )
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  const letters = parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : (parts[0] ?? '?')[0]
  return letters.toUpperCase()
}
