// How the editor shows a linked page. cms-guide.md §6: links come with any
// status, "so the CMS can warn about links to unpublished items"; §7.4 lets
// the save keep them (the CMS warns, it doesn't block).

import type { ItemRef } from '@/lib/content-form'
import { STATUS_LABEL } from '@/lib/content-list'

/** The edit screen of a page. */
export const contentItemHref = (item: Pick<ItemRef, 'id' | 'contentTypeKey'>) =>
  `/content/${encodeURIComponent(item.contentTypeKey)}/${item.id}`

/** Why a linked page won't show on the website, or null when it will. */
export function linkWarning(
  item: Pick<ItemRef, 'status' | 'deleted'>,
): { label: string; detail: string } | null {
  if (item.deleted) {
    return {
      label: 'Deleted',
      detail: 'This page was deleted, so the website doesn’t show the link.',
    }
  }
  if (item.status !== 'PUBLISHED') {
    return {
      label: STATUS_LABEL[item.status],
      detail: `This page is ${STATUS_LABEL[item.status].toLowerCase()}, so the website doesn’t show it yet.`,
    }
  }
  return null
}
