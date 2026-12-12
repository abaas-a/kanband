export type Priority = 'low' | 'medium' | 'high'

export interface Column {
  id: string
  user_id: string
  title: string
  position: number
  wip_limit: number | null
  created_at: string
}

export interface Task {
  id: string
  user_id: string
  column_id: string
  title: string
  notes: string
  due_date: string | null
  priority: Priority | null
  position: number
  created_at: string
  updated_at: string
}

export const byPosition = <T extends { position: number }>(a: T, b: T) => a.position - b.position

/** Works in non-secure contexts (e.g. testing over LAN http) where crypto.randomUUID is missing. */
export function uuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16)
  })
}

/** Fractional ordering: a position between two neighbours, so a move only rewrites one row. */
export function positionBetween(prev?: number, next?: number): number {
  if (prev !== undefined && next !== undefined) return (prev + next) / 2
  if (prev !== undefined) return prev + 1024
  if (next !== undefined) return next - 1024
  return 1024
}
