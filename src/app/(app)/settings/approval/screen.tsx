'use client'

import Box from '@mui/material/Box'
import FormControlLabel from '@mui/material/FormControlLabel'
import Stack from '@mui/material/Stack'
import Switch from '@mui/material/Switch'
import Typography from '@mui/material/Typography'
import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useMe } from '@/components/session'
import {
  ConfirmDialog,
  ErrorNotice,
  Loading,
  NoPermission,
  Notice,
  PageHeader,
  Panel,
} from '@/components/ui'
import { ApiError, bodyMessage, cms } from '@/lib/api/client'
import {
  APPROVAL_SETTING_KEY,
  APPROVALS_KEY,
  CONTENT_ITEMS_KEY,
  CONTENT_TYPES_KEY,
} from '@/lib/api/query-keys'
import { describeError } from '@/lib/errors'
import { notify } from '@/lib/notify'
import { useApprovalSetting } from '../../approvals/queries'

/**
 * cms-access-and-workflow.md §5.3: the approval switch. Off at launch; only
 * a Super Admin changes it, and it takes effect at once (cms-guide.md §9.3
 * PUT /cms/settings/approval).
 */
export function ApprovalSettingScreen() {
  const me = useMe()
  // Display only: the backend's PUT is Super Admin only.
  if (!me.isSuperAdmin) return <NoPermission />
  return <Setting />
}

function Setting() {
  const queryClient = useQueryClient()
  const setting = useApprovalSetting()
  const [asking, setAsking] = useState<boolean | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function save(required: boolean) {
    setBusy(true)
    setError(null)
    try {
      const {
        data,
        error: body,
        response,
      } = await cms.PUT('/cms/settings/approval', {
        body: { required },
      })
      if (!response.ok) {
        throw new ApiError(response.status, bodyMessage(body) ?? response.statusText, body)
      }
      queryClient.setQueryData(APPROVAL_SETTING_KEY, data ?? { required })
      // Every page's `can.publishDirectly` follows the switch (§9.2).
      void queryClient.invalidateQueries({ queryKey: CONTENT_ITEMS_KEY })
      void queryClient.invalidateQueries({ queryKey: CONTENT_TYPES_KEY })
      void queryClient.invalidateQueries({ queryKey: APPROVALS_KEY })
      notify(required ? 'Approval is on.' : 'Approval is off.', 'success')
      setAsking(null)
    } catch (e) {
      setError(describeError(e))
      setAsking(null)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <PageHeader
        title="Approval"
        subtitle="Whether changes to pages on the website wait for an approver."
      />
      {setting.error ? (
        <ErrorNotice error={setting.error} onRetry={() => void setting.refetch()} />
      ) : !setting.data ? (
        <Loading />
      ) : (
        <Panel>
          {error && <Notice severity="error">{error}</Notice>}
          <FormControlLabel
            control={
              <Switch
                checked={setting.data.required}
                onChange={(e) => setAsking(e.target.checked)}
                disabled={busy}
              />
            }
            label={
              <Typography sx={{ fontWeight: 500 }}>
                {setting.data.required ? 'Approval is on' : 'Approval is off'}
              </Typography>
            }
          />
          <Stack spacing={2} sx={{ mt: 2, maxWidth: 720 }}>
            <Explanation />
          </Stack>
        </Panel>
      )}
      <ConfirmDialog
        open={asking !== null}
        title={asking ? 'Turn approval on?' : 'Turn approval off?'}
        confirmLabel={asking ? 'Turn on' : 'Turn off'}
        busy={busy}
        onConfirm={() => void save(asking === true)}
        onClose={() => setAsking(null)}
      >
        {asking
          ? 'From now on, changes to pages on the website by people who can’t approve them wait for an approver. It takes effect at once.'
          : 'From now on, every save by someone with edit permission goes live at once. Changes already waiting stay waiting until an approver approves or rejects them.'}
      </ConfirmDialog>
    </>
  )
}

function Explanation() {
  return (
    <>
      <Box>
        <Typography variant="subtitle2">When it’s on</Typography>
        <Typography variant="body2" component="ul" sx={{ m: 0, pl: 2.5 }}>
          <li>
            Saving, publishing, unpublishing or deleting a page that is on the website, and
            restoring one of its versions, waits for an approver. The website keeps showing the page
            as it was until then. The button reads “Send for approval”.
          </li>
          <li>
            People whose role has Approve for the page’s department and language publish directly,
            and approve or reject the others’ changes under Approvals.
          </li>
          <li>
            Drafts and unpublished pages still save at once: they aren’t on the website. Publishing
            one waits for approval.
          </li>
          <li>
            Only one change per page waits at a time. Until it is decided, nobody else can change
            that page.
          </li>
        </Typography>
      </Box>
      <Box>
        <Typography variant="subtitle2">When it’s off</Typography>
        <Typography variant="body2" component="ul" sx={{ m: 0, pl: 2.5 }}>
          <li>Every save by someone with edit permission goes live at once.</li>
          <li>
            Changes already waiting stay: approvers still approve or reject them under Approvals.
          </li>
        </Typography>
      </Box>
      <Typography variant="body2" color="text.secondary">
        Menus, site settings, sitewide contacts, users, roles, departments and tags never need
        approval.
      </Typography>
    </>
  )
}
