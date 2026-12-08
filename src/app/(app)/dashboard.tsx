'use client'

import Chip from '@mui/material/Chip'
import Stack from '@mui/material/Stack'
import Typography from '@mui/material/Typography'
import { useMe } from '@/components/session'
import { PageHeader, Panel } from '@/components/ui'

// A placeholder until there is content to summarise (Phase 2). It shows what
// the backend says this account covers, which is what the menus are built from.
export function Dashboard() {
  const me = useMe()
  return (
    <>
      <PageHeader
        title={`Welcome, ${me.name}`}
        subtitle="The NID website's content, in one place."
      />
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
