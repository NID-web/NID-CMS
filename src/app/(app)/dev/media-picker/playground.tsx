'use client'

import Button from '@mui/material/Button'
import Stack from '@mui/material/Stack'
import Typography from '@mui/material/Typography'
import { useState } from 'react'
import { MediaPicker } from '@/components/media/MediaPicker'
import { MediaThumb } from '@/components/media/MediaThumb'
import { Notice, PageHeader } from '@/components/ui'
import { ACCEPT_LABEL, mediaName, type Media, type MediaAccept } from '@/lib/media'

const ACCEPTS: MediaAccept[] = ['images', 'videos', 'documents', 'visual']

export function PickerPlayground() {
  const [accept, setAccept] = useState<MediaAccept | null>(null)
  const [chosen, setChosen] = useState<Media | null>(null)

  return (
    <>
      <PageHeader title="Media picker" subtitle="Development only." />
      <Notice>Opens the picker the item editor will use, with each filter.</Notice>
      <Stack direction="row" spacing={1} sx={{ mb: 3, flexWrap: 'wrap' }}>
        {ACCEPTS.map((value) => (
          <Button key={value} variant="outlined" onClick={() => setAccept(value)}>
            Pick {ACCEPT_LABEL[value]}
          </Button>
        ))}
      </Stack>
      {chosen && (
        <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }} aria-label="Chosen file">
          <MediaThumb media={chosen} size={80} />
          <div>
            <Typography>Chosen: {mediaName(chosen)}</Typography>
            <Typography variant="body2" color="text.secondary">
              {chosen.mediaType} · {chosen.id}
            </Typography>
          </div>
        </Stack>
      )}
      {accept && (
        <MediaPicker
          open
          accept={accept}
          onClose={() => setAccept(null)}
          onSelect={(media) => {
            setChosen(media)
            setAccept(null)
          }}
        />
      )}
    </>
  )
}
