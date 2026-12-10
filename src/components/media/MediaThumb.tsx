'use client'

import DescriptionOutlined from '@mui/icons-material/DescriptionOutlined'
import ImageNotSupportedOutlined from '@mui/icons-material/ImageNotSupportedOutlined'
import MovieOutlined from '@mui/icons-material/MovieOutlined'
import Box from '@mui/material/Box'
import { useState } from 'react'
import type { Media } from '@/lib/media'

/**
 * A square preview of a library file: the image itself, or an icon for a
 * video or document (the backend makes no thumbnails, §1 of
 * media-storage-implementation.md, so loading every video would be heavy).
 */
export function MediaThumb({
  media,
  size = '100%',
}: {
  media: Pick<Media, 'url' | 'mediaType' | 'altText'>
  size?: number | string
}) {
  // A file the browser can't load (moved, or a host that doesn't serve it)
  // shows an icon instead of a broken-image box.
  const [failed, setFailed] = useState(false)
  return (
    <Box
      sx={{
        width: size,
        aspectRatio: '1 / 1',
        bgcolor: 'grey.100',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
        color: 'text.secondary',
      }}
    >
      {media.mediaType === 'IMAGE' && failed ? (
        <ImageNotSupportedOutlined sx={{ fontSize: 40 }} titleAccess="Preview unavailable" />
      ) : media.mediaType === 'IMAGE' ? (
        <Box
          component="img"
          src={media.url}
          // The card's name says what it is; the alt text is for the website.
          alt=""
          loading="lazy"
          onError={() => setFailed(true)}
          sx={{ width: '100%', height: '100%', objectFit: 'cover' }}
        />
      ) : media.mediaType === 'VIDEO' ? (
        <MovieOutlined sx={{ fontSize: 40 }} />
      ) : (
        <DescriptionOutlined sx={{ fontSize: 40 }} />
      )}
    </Box>
  )
}
