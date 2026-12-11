'use client'

import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Chip from '@mui/material/Chip'
import FormControlLabel from '@mui/material/FormControlLabel'
import Stack from '@mui/material/Stack'
import Switch from '@mui/material/Switch'
import TextField from '@mui/material/TextField'
import Typography from '@mui/material/Typography'
import { useState } from 'react'
import { HindiText } from '@/components/editor/hindi'
import { useLeaveGuard } from '@/components/editor/useLeaveGuard'
import { ErrorNotice, Loading, Panel } from '@/components/ui'
import { notify } from '@/lib/notify'
import { parseSetting, settingDraft, VALUE_TYPE_LABEL, type SiteSetting } from '@/lib/site-settings'
import { useSaveSetting, useSiteSettings } from './queries'

/**
 * §10.1 point 6: the CMS edits the values of the settings that exist; a
 * developer adds new ones, since a setting only does something once the
 * website reads it. Each is saved on its own.
 */
export function SettingsPanel() {
  const settings = useSiteSettings()
  return (
    <Panel title="Settings">
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        Settings the website reads. New settings are added by a developer, once the website uses
        them.
      </Typography>
      {settings.error ? (
        <ErrorNotice error={settings.error} onRetry={() => void settings.refetch()} />
      ) : !settings.data ? (
        <Loading />
      ) : settings.data.length === 0 ? (
        <Typography color="text.secondary">No settings.</Typography>
      ) : (
        <Stack spacing={3} role="list" aria-label="Settings">
          {settings.data.map((setting) => (
            // Remounted with each saved value, so the form starts from it.
            <SettingRow
              key={`${setting.key}:${JSON.stringify([setting.value, setting.valueHi])}`}
              setting={setting}
            />
          ))}
        </Stack>
      )}
    </Panel>
  )
}

function SettingRow({ setting }: { setting: SiteSetting }) {
  const save = useSaveSetting(setting.key)
  const loaded = settingDraft(setting)
  const [draft, setDraft] = useState(loaded)
  const [valueHi, setValueHi] = useState(setting.valueHi ?? null)
  const [error, setError] = useState<string | null>(null)
  const isText = setting.valueType === 'STRING'
  const changed = draft !== loaded || (isText && (valueHi ?? null) !== (setting.valueHi ?? null))
  const leaveDialog = useLeaveGuard(changed && !save.isPending)

  function submit() {
    const parsed = parseSetting(setting.valueType, draft)
    if ('error' in parsed) {
      setError(parsed.error)
      return
    }
    setError(null)
    save.mutate(
      // §11.3: valueHi for text settings only; empty is "no Hindi".
      isText
        ? { value: parsed.value, valueHi: valueHi?.trim() ? valueHi : null }
        : { value: parsed.value },
      { onSuccess: () => notify(`“${setting.key}” saved. It’s live on the website.`, 'success') },
    )
  }

  const label = setting.key
  return (
    <Box role="listitem" aria-label={setting.key}>
      {leaveDialog}
      <Stack
        direction="row"
        spacing={1}
        useFlexGap
        sx={{ alignItems: 'center', mb: 1, flexWrap: 'wrap' }}
      >
        <Typography component="code" sx={{ fontFamily: 'monospace', fontWeight: 500 }}>
          {setting.key}
        </Typography>
        <Chip size="small" variant="outlined" label={VALUE_TYPE_LABEL[setting.valueType]} />
        {setting.group && (
          <Typography variant="caption" color="text.secondary">
            Group: {setting.group}
          </Typography>
        )}
      </Stack>
      {save.error && <ErrorNotice error={save.error} />}
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ alignItems: 'flex-start' }}>
        <Box sx={{ flex: 1, minWidth: 0, width: '100%' }}>
          {setting.valueType === 'BOOLEAN' ? (
            <FormControlLabel
              control={
                <Switch
                  checked={draft === true}
                  onChange={(e) => setDraft(e.target.checked)}
                  slotProps={{ input: { 'aria-label': label } }}
                />
              }
              label={draft === true ? 'True' : 'False'}
            />
          ) : (
            <TextField
              label="Value"
              fullWidth
              size="small"
              value={String(draft)}
              onChange={(e) => {
                setDraft(e.target.value)
                setError(null)
              }}
              error={!!error}
              helperText={
                error ??
                (setting.valueType === 'JSON'
                  ? 'A JSON object { … } or list [ … ].'
                  : isText
                    ? 'Spaces at the start and end are kept.'
                    : undefined)
              }
              type={setting.valueType === 'NUMBER' ? 'number' : 'text'}
              multiline={setting.valueType === 'JSON'}
              minRows={setting.valueType === 'JSON' ? 4 : undefined}
              slotProps={{
                htmlInput: {
                  'aria-label': label,
                  ...(setting.valueType === 'JSON' && {
                    style: { fontFamily: 'monospace' },
                    spellCheck: false,
                  }),
                },
              }}
            />
          )}
          {isText && <HindiText label="Value" size="small" value={valueHi} onChange={setValueHi} />}
        </Box>
        <Button variant="outlined" onClick={submit} disabled={!changed} loading={save.isPending}>
          Save
        </Button>
      </Stack>
    </Box>
  )
}
