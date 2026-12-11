'use client'

import { HindiProvider } from '@/components/editor/hindi'
import { requirePermission } from '@/components/session'
import { PageHeader } from '@/components/ui'
import { ContactsPanel } from './contacts'
import { SettingsPanel } from './settings'
import { ThemesPanel } from './themes'

/**
 * cms-guide.md §3.10, §10.2: sitewide settings, contacts and themes. No
 * approval and no versions: each save goes live at once (§10.1 point 1).
 */
export const SiteScreen = requirePermission('site.manage', function SiteScreen() {
  return (
    // §11.3: Hindi for text settings and contact labels comes with site.manage,
    // not with a language in the user's roles.
    <HindiProvider readOnly={false} open={false}>
      <PageHeader
        title="Site"
        subtitle="Settings, contacts and themes for the whole website. Each save goes live at once."
      />
      <SettingsPanel />
      <ContactsPanel />
      <ThemesPanel />
    </HindiProvider>
  )
})
