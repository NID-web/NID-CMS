'use client'

import { useQuery } from '@tanstack/react-query'
import { Notice } from '@/components/ui'
import { cms, unwrap } from '@/lib/api/client'
import { CONTENT_ITEMS_KEY } from '@/lib/api/query-keys'
import type { FormDefinition, Item } from '@/lib/content-form'
import { formatDateTime } from '@/lib/dates'
import { englishChanges, versionAtHindiSave } from '@/lib/hindi'

/**
 * "Hindi may be out of date" (cms-guide.md §11.1 point 6), with the English
 * texts that changed since the Hindi was last saved when a kept version
 * shows them: two GETs, made only for a flagged page. Without such a
 * version (only the last 5 are kept) the notice stands alone.
 */
export function HindiOutOfDate({ item, form }: { item: Item; form: FormDefinition }) {
  const { outOfDate, hindiTextUpdatedAt } = item.hindi
  const changes = useQuery({
    queryKey: [...CONTENT_ITEMS_KEY, 'hindi-changes', item.id, item.updatedAt],
    enabled: outOfDate,
    staleTime: Infinity,
    retry: false,
    queryFn: async () => {
      const versions = await unwrap(
        cms.GET('/cms/content-items/{id}/versions', { params: { path: { id: item.id } } }),
      )
      const number = versionAtHindiSave(versions, hindiTextUpdatedAt)
      if (number === null) return null
      const version = await unwrap(
        cms.GET('/cms/content-items/{id}/versions/{number}', {
          params: { path: { id: item.id, number } },
        }),
      )
      // §9.3: a version's page has the shape of GET /cms/content-items/{id}.
      return englishChanges(version.item as unknown as Item, item, form)
    },
  })
  if (!outOfDate) return null

  const since = hindiTextUpdatedAt ? ` on ${formatDateTime(hindiTextUpdatedAt)}` : ''
  const list = changes.data?.length ? changes.data : null
  return (
    <Notice severity="warning" title="Hindi may be out of date">
      {`The English text changed after the Hindi was last saved${since}.`}
      {list && ` Changed since then: ${list.join(', ')}.`}
      {/* The flag is a time, not a comparison: English changed and changed back still sets it. */}
      {changes.data?.length === 0 &&
        ' Its English text is the same now as it was then, so the Hindi is likely still current.'}
    </Notice>
  )
}
