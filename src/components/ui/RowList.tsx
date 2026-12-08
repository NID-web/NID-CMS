import Divider from '@mui/material/Divider'
import List from '@mui/material/List'
import Paper from '@mui/material/Paper'
import Typography from '@mui/material/Typography'
import { Fragment } from 'react'
import { Loading } from './Loading'

/** A bordered list of rows, with loading and empty states. */
export function RowList<T>({
  rows,
  rowKey,
  renderRow,
  loading = false,
  empty = 'Nothing here yet.',
}: {
  rows: readonly T[] | undefined
  rowKey: (row: T) => React.Key
  renderRow: (row: T) => React.ReactNode
  loading?: boolean
  empty?: React.ReactNode
}) {
  return (
    <Paper variant="outlined">
      {loading && !rows ? (
        <Loading />
      ) : !rows?.length ? (
        <Typography color="text.secondary" sx={{ p: 3, textAlign: 'center' }}>
          {empty}
        </Typography>
      ) : (
        <List disablePadding>
          {rows.map((row, index) => (
            <Fragment key={rowKey(row)}>
              {index > 0 && <Divider component="li" />}
              {renderRow(row)}
            </Fragment>
          ))}
        </List>
      )}
    </Paper>
  )
}
