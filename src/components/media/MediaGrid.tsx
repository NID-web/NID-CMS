'use client'

import Box from '@mui/material/Box'
import ButtonBase from '@mui/material/ButtonBase'
import Typography from '@mui/material/Typography'
import { formatBytes, mediaName, TYPE_LABEL, type Media } from '@/lib/media'
import { MediaThumb } from './MediaThumb'

/** The library's files as cards. One may be selected; a double click chooses it. */
export function MediaGrid({
  items,
  selectedId,
  label,
  onSelect,
  onChoose,
}: {
  items: readonly Media[]
  selectedId: string | null
  /** Names the list for screen readers. */
  label: string
  onSelect: (media: Media) => void
  onChoose?: (media: Media) => void
}) {
  return (
    <Box
      component="ul"
      aria-label={label}
      sx={{
        listStyle: 'none',
        m: 0,
        p: 0,
        display: 'grid',
        gap: 1.5,
        gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))',
      }}
    >
      {items.map((media) => {
        const selected = media.id === selectedId
        const name = mediaName(media)
        return (
          <li key={media.id}>
            <ButtonBase
              onClick={() => onSelect(media)}
              onDoubleClick={onChoose ? () => onChoose(media) : undefined}
              aria-pressed={selected}
              aria-label={`${name}, ${TYPE_LABEL[media.mediaType].toLowerCase()}`}
              sx={{
                display: 'block',
                width: '100%',
                textAlign: 'left',
                borderRadius: 1,
                overflow: 'hidden',
                border: 2,
                borderColor: selected ? 'primary.main' : 'divider',
                bgcolor: 'background.paper',
                '&:focus-visible': { outline: 2, outlineColor: 'primary.main', outlineOffset: 2 },
              }}
            >
              <MediaThumb media={media} />
              <Box sx={{ px: 1, py: 0.75 }}>
                <Typography variant="body2" noWrap title={name}>
                  {name}
                </Typography>
                <Typography variant="caption" color="text.secondary" noWrap component="div">
                  {TYPE_LABEL[media.mediaType]} · {formatBytes(media.fileSizeBytes)}
                </Typography>
              </Box>
            </ButtonBase>
          </li>
        )
      })}
    </Box>
  )
}
