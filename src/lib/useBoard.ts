import { useCallback, useEffect, useRef, useState } from 'react'
import type { Dispatch, SetStateAction } from 'react'
import type { RealtimePostgresChangesPayload } from '@supabase/supabase-js'
import { supabase } from './supabase'
import { byPosition, positionBetween, uuid } from './types'
import type { Column, Task } from './types'

type Table = 'columns' | 'tasks'
type Op =
  | { kind: 'upsert'; table: Table; row: Column | Task }
  | { kind: 'delete'; table: Table; id: string }

export type SyncStatus = 'loading' | 'syncing' | 'synced' | 'offline'

const cacheKey = (uid: string) => `kanban:cache:${uid}`
const queueKey = (uid: string) => `kanban:queue:${uid}`

function readJSON<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

function writeJSON(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    /* storage full or unavailable: the app still works, just without the offline cache */
  }
}

/** Postgrest returns an error with an empty code when the request never reached the server. */
const isNetworkError = (err: { code?: string }) => !navigator.onLine || !err.code

function upsertById<T extends { id: string }>(list: T[], row: T): T[] {
  const i = list.findIndex((x) => x.id === row.id)
  if (i === -1) return [...list, row]
  const copy = list.slice()
  copy[i] = row
  return copy
}

export function useBoard(userId: string) {
  const [columns, setColumns] = useState<Column[]>(() => readJSON(cacheKey(userId), { columns: [] as Column[] }).columns)
  const [tasks, setTasks] = useState<Task[]>(() => readJSON(cacheKey(userId), { tasks: [] as Task[] }).tasks)
  const [status, setStatus] = useState<SyncStatus>('loading')
  const [error, setError] = useState<string | null>(null)

  const queue = useRef<Op[]>(readJSON<Op[]>(queueKey(userId), []))
  const flushing = useRef(false)

  // Keep an offline copy of the board on this device.
  useEffect(() => {
    writeJSON(cacheKey(userId), { columns, tasks })
  }, [userId, columns, tasks])

  const saveQueue = useCallback(() => writeJSON(queueKey(userId), queue.current), [userId])

  /** Push queued local changes to Supabase, in order. Stops (and keeps the queue) if offline. */
  const flush = useCallback(async () => {
    if (flushing.current) return
    flushing.current = true
    try {
      while (queue.current.length) {
        const op = queue.current[0]
        const { error: err } =
          op.kind === 'upsert'
            ? await supabase.from(op.table).upsert(op.row as unknown as Record<string, unknown>)
            : await supabase.from(op.table).delete().eq('id', op.id)
        if (err) {
          if (isNetworkError(err)) {
            setStatus('offline')
            return
          }
          // The server rejected it (e.g. the column was deleted on another device). Drop it.
          setError(err.message)
        }
        queue.current = queue.current.slice(1)
        saveQueue()
      }
      setStatus('synced')
    } finally {
      flushing.current = false
    }
  }, [saveQueue])

  const enqueue = useCallback(
    (op: Op) => {
      queue.current = [...queue.current, op]
      saveQueue()
      setStatus('syncing')
      void flush()
    },
    [flush, saveQueue],
  )

  /** Send pending changes, then pull the latest board from the server. */
  const refresh = useCallback(async () => {
    await flush()
    if (queue.current.length) return // still offline; keep showing local data
    const [c, t] = await Promise.all([
      supabase.from('columns').select('*').order('position'),
      supabase.from('tasks').select('*').order('position'),
    ])
    const err = c.error ?? t.error
    if (err) {
      if (isNetworkError(err)) setStatus('offline')
      else setError(err.message)
      return
    }
    if (queue.current.length) return // user changed something while we were fetching
    setColumns(c.data as Column[])
    setTasks(t.data as Task[])
    setStatus('synced')
  }, [flush])

  // Live updates from other devices.
  useEffect(() => {
    const hasPending = (id: string) =>
      queue.current.some((op) => (op.kind === 'delete' ? op.id === id : op.row.id === id))

    function apply<T extends { id: string }>(set: Dispatch<SetStateAction<T[]>>) {
      return (payload: RealtimePostgresChangesPayload<T>) => {
        if (payload.eventType === 'DELETE') {
          const id = (payload.old as Partial<T>).id
          if (id) set((list) => list.filter((x) => x.id !== id))
          return
        }
        const row = payload.new as T
        // Ignore echoes of rows we're still sending, so they don't flicker back to an older state.
        if (hasPending(row.id)) return
        set((list) => upsertById(list, row))
      }
    }

    const filter = `user_id=eq.${userId}`
    const channel = supabase
      .channel(`board:${userId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'columns', filter }, apply<Column>(setColumns))
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'columns', filter }, apply<Column>(setColumns))
      // Delete events can't be filtered server-side; unknown ids are simply ignored.
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'columns' }, apply<Column>(setColumns))
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'tasks', filter }, apply<Task>(setTasks))
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'tasks', filter }, apply<Task>(setTasks))
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'tasks' }, apply<Task>(setTasks))
      .subscribe((s) => {
        // (Re)connected: catch up on anything missed while the socket was down.
        if (s === 'SUBSCRIBED') void refresh()
      })

    // Phones suspend background tabs, so resync whenever the app comes back.
    const onVisible = () => document.visibilityState === 'visible' && void refresh()
    const onOnline = () => void refresh()
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('online', onOnline)
    window.addEventListener('focus', onOnline)
    void refresh()

    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('online', onOnline)
      window.removeEventListener('focus', onOnline)
      void supabase.removeChannel(channel)
    }
  }, [userId, refresh])

  // ---- Task actions -------------------------------------------------------

  const addTask = useCallback(
    (columnId: string, title: string) => {
      const inCol = tasks.filter((t) => t.column_id === columnId).sort(byPosition)
      const now = new Date().toISOString()
      const task: Task = {
        id: uuid(),
        user_id: userId,
        column_id: columnId,
        title,
        notes: '',
        due_date: null,
        priority: null,
        position: positionBetween(inCol.at(-1)?.position, undefined),
        created_at: now,
        updated_at: now,
      }
      setTasks((list) => [...list, task])
      enqueue({ kind: 'upsert', table: 'tasks', row: task })
    },
    [tasks, userId, enqueue],
  )

  const updateTask = useCallback(
    (id: string, patch: Partial<Omit<Task, 'id' | 'user_id'>>) => {
      const current = tasks.find((t) => t.id === id)
      if (!current) return
      let next: Task = { ...current, ...patch, updated_at: new Date().toISOString() }
      // Moved to another column via the editor: put it at the bottom of that column.
      if (patch.column_id && patch.column_id !== current.column_id && patch.position === undefined) {
        const inCol = tasks.filter((t) => t.column_id === patch.column_id).sort(byPosition)
        next = { ...next, position: positionBetween(inCol.at(-1)?.position, undefined) }
      }
      setTasks((list) => upsertById(list, next))
      enqueue({ kind: 'upsert', table: 'tasks', row: next })
    },
    [tasks, enqueue],
  )

  const deleteTask = useCallback(
    (id: string) => {
      setTasks((list) => list.filter((t) => t.id !== id))
      enqueue({ kind: 'delete', table: 'tasks', id })
    },
    [enqueue],
  )

  // ---- Column actions -----------------------------------------------------

  const addColumn = useCallback(
    (title: string, wipLimit: number | null = null) => {
      const sorted = [...columns].sort(byPosition)
      const col: Column = {
        id: uuid(),
        user_id: userId,
        title,
        position: positionBetween(sorted.at(-1)?.position, undefined),
        wip_limit: wipLimit,
        created_at: new Date().toISOString(),
      }
      setColumns((list) => [...list, col])
      enqueue({ kind: 'upsert', table: 'columns', row: col })
    },
    [columns, userId, enqueue],
  )

  const updateColumn = useCallback(
    (id: string, patch: Partial<Pick<Column, 'title' | 'wip_limit' | 'position'>>) => {
      const current = columns.find((c) => c.id === id)
      if (!current) return
      const next = { ...current, ...patch }
      setColumns((list) => upsertById(list, next))
      enqueue({ kind: 'upsert', table: 'columns', row: next })
    },
    [columns, enqueue],
  )

  /** Shift a column one place left (-1) or right (+1). */
  const moveColumn = useCallback(
    (id: string, dir: -1 | 1) => {
      const sorted = [...columns].sort(byPosition)
      const i = sorted.findIndex((c) => c.id === id)
      const j = i + dir
      if (i === -1 || j < 0 || j >= sorted.length) return
      const without = sorted.filter((c) => c.id !== id)
      const position = positionBetween(without[j - 1]?.position, without[j]?.position)
      updateColumn(id, { position })
    },
    [columns, updateColumn],
  )

  const deleteColumn = useCallback(
    (id: string) => {
      // Tasks are removed by the database's ON DELETE CASCADE; mirror that locally.
      setTasks((list) => list.filter((t) => t.column_id !== id))
      setColumns((list) => list.filter((c) => c.id !== id))
      enqueue({ kind: 'delete', table: 'columns', id })
    },
    [enqueue],
  )

  const clearColumn = useCallback(
    (id: string) => {
      for (const t of tasks) if (t.column_id === id) enqueue({ kind: 'delete', table: 'tasks', id: t.id })
      setTasks((list) => list.filter((t) => t.column_id !== id))
    },
    [tasks, enqueue],
  )

  return {
    columns,
    tasks,
    status,
    error,
    clearError: () => setError(null),
    refresh,
    addTask,
    updateTask,
    deleteTask,
    addColumn,
    updateColumn,
    moveColumn,
    deleteColumn,
    clearColumn,
  }
}

export type BoardApi = ReturnType<typeof useBoard>
