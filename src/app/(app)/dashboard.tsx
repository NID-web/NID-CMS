'use client'

import Box from '@mui/material/Box'
import Card from '@mui/material/Card'
import CardActionArea from '@mui/material/CardActionArea'
import CardContent from '@mui/material/CardContent'
import Chip from '@mui/material/Chip'
import Skeleton from '@mui/material/Skeleton'
import Stack from '@mui/material/Stack'
import Typography from '@mui/material/Typography'
import Link from 'next/link'
import { useMe } from '@/components/session'
import { contentTypeHref } from '@/components/shell/nav'
import { ErrorNotice, Notice, PageHeader, Panel } from '@/components/ui'
import { useContentTypes } from './content/queries'

// The content this account can work on (cms-guide.md §6), then what the
// backend says it covers, which is what the menus are built from.
export function Dashboard() {
  const me = useMe()
  return (
    <>
      <PageHeader
        title={`Welcome, ${me.name}`}
        subtitle="The NID website's content, in one place."
      />
      {/* Approval counts (GET /cms/approvals/counts, cms-guide.md §9.3) go
          above the content once the approvals screens exist. */}
      <ContentTypeCards />
      <Panel title="Your access">
        <Stack spacing={2}>
          <Access label="Roles">
            {me.isSuperAdmin && <Chip label="Super Admin" color="primary" size="small" />}
            {me.roles
              .filter((role) => !(me.isSuperAdmin && role.name === 'Super Admin'))
              .map((role) => (
                <Chip key={role.id} label={role.name} size="small" />
              ))}
          </Access>
          <Access label="Departments">
            {me.allDepartments ? (
              <Chip label="All departments" size="small" variant="outlined" />
            ) : (
              me.departments.map((d) => (
                <Chip key={d.id} label={d.name} size="small" variant="outlined" />
              ))
            )}
          </Access>
          <Access label="Languages">
            {me.allLanguages ? (
              <Chip label="All languages" size="small" variant="outlined" />
            ) : (
              me.languages.map((code) => (
                <Chip key={code} label={code.toUpperCase()} size="small" variant="outlined" />
              ))
            )}
          </Access>
        </Stack>
      </Panel>
    </>
  )
}

function Access({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <Stack
      direction={{ xs: 'column', sm: 'row' }}
      spacing={1}
      sx={{ alignItems: { sm: 'center' } }}
    >
      <Typography variant="body2" color="text.secondary" sx={{ width: 120, flexShrink: 0 }}>
        {label}
      </Typography>
      <Stack direction="row" useFlexGap spacing={1} sx={{ flexWrap: 'wrap' }}>
        {children}
      </Stack>
    </Stack>
  )
}

function ContentTypeCards() {
  const types = useContentTypes()

  if (types.error && !types.data) {
    return <ErrorNotice error={types.error} onRetry={() => types.refetch()} />
  }
  if (types.data && !types.data.length) {
    return (
      <Notice>
        You don’t have access to any content yet. Ask your admin for a role if you need to edit the
        website.
      </Notice>
    )
  }
  return (
    <Box component="section" aria-labelledby="dashboard-content" sx={{ mb: 3 }}>
      <Typography id="dashboard-content" variant="h6" component="h2" sx={{ mb: 1.5 }}>
        Content
      </Typography>
      <Box
        component="ul"
        sx={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))',
          gap: 2,
          listStyle: 'none',
          m: 0,
          p: 0,
        }}
      >
        {types.data
          ? types.data.map((type) => (
              <li key={type.key}>
                <Card variant="outlined" sx={{ height: '100%' }}>
                  <CardActionArea
                    component={Link}
                    href={contentTypeHref(type.key)}
                    sx={{ height: '100%' }}
                  >
                    <CardContent>
                      <Typography variant="subtitle1" component="h3">
                        {type.displayName}
                      </Typography>
                      <Typography variant="body2" color="text.secondary">
                        {type.itemCount === 1 ? '1 item' : `${type.itemCount} items`}
                      </Typography>
                    </CardContent>
                  </CardActionArea>
                </Card>
              </li>
            ))
          : [0, 1, 2, 3].map((n) => (
              <li key={n}>
                <Skeleton variant="rounded" height={80} />
              </li>
            ))}
      </Box>
    </Box>
  )
}
