// A tiny store for snackbars, so code outside React (the query cache's error
// handlers) can raise one. <Snackbars /> in the providers shows them.

export type Severity = 'success' | 'info' | 'warning' | 'error'
export interface Notice {
  id: number
  message: string
  severity: Severity
}

let queue: Notice[] = []
let nextId = 1
const listeners = new Set<() => void>()

function emit() {
  for (const listener of listeners) listener()
}

export const notifications = {
  subscribe(listener: () => void) {
    listeners.add(listener)
    return () => listeners.delete(listener)
  },
  /** The notice on screen now, if any. */
  current: (): Notice | undefined => queue[0],
  dismiss(id: number) {
    queue = queue.filter((notice) => notice.id !== id)
    emit()
  },
}

export function notify(message: string, severity: Severity = 'info') {
  // The same failure from several queries at once is one message.
  if (queue.some((notice) => notice.message === message)) return
  queue = [...queue, { id: nextId++, message, severity }]
  emit()
}
