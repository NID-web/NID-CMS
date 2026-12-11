'use client'

import { useState, type DragEvent } from 'react'

/**
 * Reordering an editor list by dragging a row's handle onto another row,
 * with the browser's own drag and drop (no library). Each list has its own
 * `group`, so a block can't be dropped among the sections or in another
 * section. The up and down buttons do the same from the keyboard.
 */
export function useDragSort(group: string, onMove: (from: number, to: number) => void) {
  // dataTransfer types are lower case; a type is visible during dragover,
  // its data only on drop.
  const type = `application/x-nid-sort-${group.toLowerCase()}`
  const [dragging, setDragging] = useState<number | null>(null)
  const [over, setOver] = useState<number | null>(null)
  const ours = (e: DragEvent) => e.dataTransfer.types.includes(type)
  const reset = () => {
    setDragging(null)
    setOver(null)
  }

  return {
    dragging,
    over,
    /** On the row's handle. */
    handleProps: (index: number) => ({
      draggable: true,
      onDragStart: (e: DragEvent<HTMLElement>) => {
        e.stopPropagation()
        e.dataTransfer.effectAllowed = 'move'
        e.dataTransfer.setData(type, String(index))
        // The row's header line, when it marks one: a whole open section or
        // a long text is too big a picture to drag (Chromium drops the drag).
        const row = e.currentTarget.closest('[data-sort-row]')
        const preview = row?.querySelector('[data-sort-preview]') ?? row
        if (preview) e.dataTransfer.setDragImage(preview, 24, 24)
        setDragging(index)
      },
      onDragEnd: reset,
    }),
    /** On the row: where it can be dropped. */
    rowProps: (index: number) => ({
      'data-sort-row': '',
      onDragOver: (e: DragEvent) => {
        if (!ours(e)) return
        e.preventDefault()
        e.stopPropagation()
        e.dataTransfer.dropEffect = 'move'
        if (over !== index) setOver(index)
      },
      onDragLeave: (e: DragEvent) => {
        if (ours(e) && !e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(null)
      },
      onDrop: (e: DragEvent) => {
        if (!ours(e)) return
        e.preventDefault()
        e.stopPropagation()
        const from = Number(e.dataTransfer.getData(type))
        reset()
        if (Number.isInteger(from) && from !== index) onMove(from, index)
      },
    }),
  }
}
