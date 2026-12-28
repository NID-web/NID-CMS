'use client'

import Autocomplete from '@mui/material/Autocomplete'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Chip from '@mui/material/Chip'
import FormControlLabel from '@mui/material/FormControlLabel'
import FormHelperText from '@mui/material/FormHelperText'
import Stack from '@mui/material/Stack'
import Switch from '@mui/material/Switch'
import TextField from '@mui/material/TextField'
import Typography from '@mui/material/Typography'
import { HindiText } from '@/components/editor/hindi'
import { OptionalText } from '@/components/editor/inputs'
import { MediaField } from '@/components/editor/MediaField'
import { ErrorNotice, Panel } from '@/components/ui'
import { emptySeo, seoFromPage, type SeoState, type Tag } from '@/lib/content-form'
import { useTagGroups } from '../../queries'

// cms-guide.md §7.4: at most 50 tags.
const MAX_TAGS = 50

/**
 * The page's tags, from every group (GET /cms/tags). Groups aren't tied to
 * types yet (cms-guide.md §4 open decision 1), so every group is offered.
 */
export function TagsPanel({
  tags,
  onChange,
  readOnly,
  error,
}: {
  tags: Tag[]
  onChange: (tags: Tag[]) => void
  readOnly: boolean
  error?: string
}) {
  const groups = useTagGroups()
  // The picker's options in the CmsTagDto shape the page holds.
  const options: Tag[] = (groups.data ?? []).flatMap((g) =>
    g.tags.map((t) => ({ ...t, taxonomyKey: g.key, taxonomyName: g.name })),
  )
  return (
    <Panel title="Tags">
      {groups.isError && <ErrorNotice error={groups.error} onRetry={() => groups.refetch()} />}
      {readOnly ? (
        tags.length === 0 ? (
          <Typography color="text.secondary">None</Typography>
        ) : (
          <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
            {tags.map((t) => (
              <Chip key={t.id} label={`${t.taxonomyName}: ${t.name}`} />
            ))}
          </Stack>
        )
      ) : (
        <Autocomplete
          multiple
          options={options}
          value={tags}
          onChange={(_, next) => onChange(next.slice(0, MAX_TAGS))}
          groupBy={(t) => t.taxonomyName}
          getOptionLabel={(t) => t.name}
          getOptionKey={(t) => t.id}
          isOptionEqualToValue={(a, b) => a.id === b.id}
          loading={groups.isPending}
          renderValue={(value, getItemProps) =>
            value.map((t, index) => {
              const { key, ...itemProps } = getItemProps({ index })
              return <Chip key={key} label={`${t.taxonomyName}: ${t.name}`} {...itemProps} />
            })
          }
          renderInput={(params) => <TextField {...params} label="Tags" error={!!error} />}
        />
      )}
      {error && <FormHelperText error>{error}</FormHelperText>}
    </Panel>
  )
}

// §11.4: the SEO texts with Hindi (not the canonical URL).
type HindiKey = 'metaTitleHi' | 'metaDescriptionHi' | 'keywordsHi' | 'ogTitleHi' | 'ogDescriptionHi'

/**
 * What search engines and link previews show (cms-guide.md §3.7). None means
 * the website uses the title and summary.
 */
export function SeoPanel({
  seo,
  page,
  summaryName,
  onChange,
  readOnly,
  errorFor,
}: {
  seo: SeoState | null
  /** The page's own title and summary, offered as the meta title and description. */
  page: { title: string; summary: string | null }
  /** What this type's editor calls the summary (summaryLabel). */
  summaryName: string
  onChange: (seo: SeoState | null) => void
  readOnly: boolean
  errorFor: (path: string) => string | undefined
}) {
  if (!seo) {
    return (
      <Panel title="SEO">
        <Typography color="text.secondary" sx={{ mb: readOnly ? 0 : 2 }}>
          None. Search engines and link previews use the page’s title and {summaryName}.
        </Typography>
        {!readOnly && (
          <Button variant="outlined" size="small" onClick={() => onChange(emptySeo())}>
            Add SEO details
          </Button>
        )}
      </Panel>
    )
  }
  const set = (patch: Partial<SeoState>) => onChange({ ...seo, ...patch })
  const suggested = seoFromPage(seo, page)
  const canSuggest =
    !readOnly &&
    (suggested.metaTitle !== seo.metaTitle || suggested.metaDescription !== seo.metaDescription)
  const text = (
    key: keyof SeoState,
    label: string,
    extra: { multiline?: boolean; helperText?: string; type?: string } = {},
    hindi?: HindiKey,
  ) => (
    <div>
      <OptionalText
        label={label}
        value={seo[key] as string | null}
        onChange={(value) => set({ [key]: value })}
        readOnly={readOnly}
        error={errorFor(`seo.${key}`)}
        minRows={extra.multiline ? 2 : undefined}
        {...extra}
      />
      {hindi && (
        <HindiText
          label={label}
          value={seo[hindi]}
          onChange={(value) => set({ [hindi]: value })}
          error={errorFor(`seo.${hindi}`)}
          multiline={extra.multiline}
          minRows={extra.multiline ? 2 : undefined}
        />
      )}
    </div>
  )
  return (
    <Panel
      title="SEO"
      actions={
        !readOnly && (
          <Button size="small" color="error" onClick={() => onChange(null)}>
            Remove SEO details
          </Button>
        )
      }
    >
      <Stack spacing={2.5}>
        {errorFor('seo') && <FormHelperText error>{errorFor('seo')}</FormHelperText>}
        {canSuggest && (
          <Box>
            <Button size="small" variant="outlined" onClick={() => onChange(suggested)}>
              Fill in from the title and {summaryName}
            </Button>
          </Box>
        )}
        {text('metaTitle', 'Meta title', {}, 'metaTitleHi')}
        {text('metaDescription', 'Meta description', { multiline: true }, 'metaDescriptionHi')}
        {text('keywords', 'Keywords', { helperText: 'Separated by commas.' }, 'keywordsHi')}
        {text('canonicalUrl', 'Canonical URL', {
          type: 'url',
          helperText: 'Only if another address is the main one for this page.',
        })}
        {text('ogTitle', 'Link preview title', {}, 'ogTitleHi')}
        {text('ogDescription', 'Link preview description', { multiline: true }, 'ogDescriptionHi')}
        <MediaField
          label="Link preview image"
          accept="images"
          value={seo.ogImage}
          onChange={(ogImage) => set({ ogImage })}
          readOnly={readOnly}
          error={errorFor('seo.ogImageMediaId')}
        />
        <Stack direction="row" spacing={3}>
          <FormControlLabel
            control={
              <Switch
                checked={seo.isIndexed}
                onChange={(e) => set({ isIndexed: e.target.checked })}
                disabled={readOnly}
              />
            }
            label="Search engines may list this page"
          />
          <FormControlLabel
            control={
              <Switch
                checked={seo.isFollowed}
                onChange={(e) => set({ isFollowed: e.target.checked })}
                disabled={readOnly}
              />
            }
            label="Search engines may follow its links"
          />
        </Stack>
      </Stack>
    </Panel>
  )
}
