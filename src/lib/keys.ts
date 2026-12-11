// Rows of the editor's lists carry a key of the form's own, never a backend
// id: section and block ids change on every save (cms-guide.md §7.2).

/** A row with the form's own key. */
export type Keyed<T> = T & { key: string }

let lastKey = 0
/** A key for a new row, unique in this browser tab. */
export const newKey = () => `k${++lastKey}`

export const keyed = <T extends object>(row: T): Keyed<T> => ({ ...row, key: newKey() })
