'use client'

import Checkbox from '@mui/material/Checkbox'
import FormControl from '@mui/material/FormControl'
import FormControlLabel from '@mui/material/FormControlLabel'
import FormGroup from '@mui/material/FormGroup'
import FormHelperText from '@mui/material/FormHelperText'
import FormLabel from '@mui/material/FormLabel'
import type { Role } from '@/lib/users'

/** A user's roles, as a list of checkboxes. The caller decides which roles to offer. */
export function RoleCheckboxes({
  roles,
  value,
  onChange,
  error,
  disabled = false,
}: {
  roles: readonly Role[]
  value: readonly number[]
  onChange: (roleIds: number[]) => void
  error?: string
  disabled?: boolean
}) {
  const toggle = (id: number, checked: boolean) =>
    onChange(checked ? [...value, id] : value.filter((roleId) => roleId !== id))

  return (
    <FormControl component="fieldset" error={!!error} disabled={disabled}>
      <FormLabel component="legend">Roles</FormLabel>
      <FormGroup>
        {roles.map((role) => (
          <FormControlLabel
            key={role.id}
            label={role.description ? `${role.name}: ${role.description}` : role.name}
            control={
              <Checkbox
                checked={value.includes(role.id)}
                onChange={(event) => toggle(role.id, event.target.checked)}
              />
            }
          />
        ))}
      </FormGroup>
      {error && <FormHelperText>{error}</FormHelperText>}
    </FormControl>
  )
}

export const AT_LEAST_ONE_ROLE = 'Choose at least one role.'
