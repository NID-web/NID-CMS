'use client'

import Button from '@mui/material/Button'
import List from '@mui/material/List'
import ListItemButton from '@mui/material/ListItemButton'
import ListItemText from '@mui/material/ListItemText'
import ListSubheader from '@mui/material/ListSubheader'
import Skeleton from '@mui/material/Skeleton'
import Typography from '@mui/material/Typography'
import Link from 'next/link'
import { useContentTypes } from '@/app/(app)/content/queries'
import { contentTypeHref, isActive } from './nav'

/**
 * The menu's Content group: one entry per type GET /cms/content-types returns,
 * in its order. The backend leaves out the types this user has no permission
 * on (cms-guide.md §6), so the CMS doesn't filter again.
 */
export function ContentNav({ pathname, onNavigate }: { pathname: string; onNavigate: () => void }) {
  const types = useContentTypes()

  // Nothing to work on: no group at all, rather than an empty heading.
  if (types.data && !types.data.length) return null

  return (
    <List
      dense
      aria-labelledby="nav-content"
      subheader={
        <ListSubheader id="nav-content" disableSticky>
          Content
        </ListSubheader>
      }
    >
      {types.data ? (
        types.data.map((type) => {
          const href = contentTypeHref(type.key)
          return (
            <ListItemButton
              key={type.key}
              component={Link}
              href={href}
              selected={isActive({ href }, pathname)}
              onClick={onNavigate}
              sx={{ pl: 3 }}
            >
              <ListItemText primary={type.displayName} />
              <Typography
                variant="caption"
                color="text.secondary"
                aria-label={`${type.itemCount} items`}
                sx={{ ml: 1 }}
              >
                {type.itemCount}
              </Typography>
            </ListItemButton>
          )
        })
      ) : types.error ? (
        <Typography component="li" variant="body2" color="text.secondary" sx={{ px: 3, py: 1 }}>
          Couldn’t load the content types.{' '}
          <Button size="small" onClick={() => types.refetch()} sx={{ minWidth: 0, p: 0 }}>
            Try again
          </Button>
        </Typography>
      ) : (
        [0, 1, 2].map((n) => (
          <Skeleton key={n} component="li" variant="text" sx={{ mx: 3, my: 0.5 }} />
        ))
      )}
    </List>
  )
}
