import { useMemo, useRef, useState } from 'react'
import {
  closestCorners,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core'
import type { DragEndEvent, DragOverEvent, DragStartEvent, UniqueIdentifier } from '@dnd-kit/core'
import { arrayMove, sortableKeyboardCoordinates } from '@dnd-kit/sortable'
import { supabase } from '../lib/supabase'
import { byPosition, positionBetween } from '../lib/types'
import type { Column, Task } from '../lib/types'
import { useBoard } from '../lib/useBoard'
import { BoardColumn } from './BoardColumn'
import { ColumnEditor } from './ColumnEditor'
import { TaskCardView } from './TaskCard'
import { TaskEditor } from './TaskEditor'

type Items = Record<string, string[]> // column id -> ordered task ids

const STATUS_LABEL = { loading: 'Loading…', syncing: 'Syncing…', synced: 'Synced', offline: 'Offline — changes saved on this device' }

export function Board({ userId, email }: { userId: string; email?: string }) {
  const board = useBoard(userId)
  const { columns, tasks } = board

  const [editingTaskId, setEditingTaskId] = useState<string | null>(null)
  const [editingColumn, setEditingColumn] = useState<Column | 'new' | null>(null)
  const [query, setQuery] = useState('')

  const sortedColumns = useMemo(() => [...columns].sort(byPosition), [columns])
  const taskById = useMemo(() => new Map(tasks.map((t) => [t.id, t])), [tasks])

  const baseItems = useMemo(() => {
    const m: Items = {}
    for (const c of sortedColumns) m[c.id] = []
    const q = query.trim().toLowerCase()
    for (const t of [...tasks].sort(byPosition)) {
      if (q && !`${t.title} ${t.notes}`.toLowerCase().includes(q)) continue
      m[t.column_id]?.push(t.id)
    }
    return m
  }, [sortedColumns, tasks, query])

  // While dragging, we work on a temporary copy of the layout so cards can hop between columns.
  const [dragItems, setDragItems] = useState<Items | null>(null)
  const dragItemsRef = useRef<Items | null>(null)
  const setDrag = (m: Items | null) => {
    dragItemsRef.current = m
    setDragItems(m)
  }
  const [activeId, setActiveId] = useState<string | null>(null)
  const items = dragItems ?? baseItems

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    // Long-press to drag on touch screens, so normal swipes still scroll the board.
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  const findContainer = (id: UniqueIdentifier, m: Items) => {
    const key = String(id)
    if (key in m) return key
    return Object.keys(m).find((c) => m[c].includes(key))
  }

  function onDragStart(e: DragStartEvent) {
    setActiveId(String(e.active.id))
    setDrag(baseItems)
    navigator.vibrate?.(15)
  }

  function onDragOver({ active, over }: DragOverEvent) {
    const m = dragItemsRef.current
    if (!over || !m) return
    const from = findContainer(active.id, m)
    const to = findContainer(over.id, m)
    if (!from || !to || from === to) return
    const activeKey = String(active.id)
    const target = [...m[to]]
    let index = String(over.id) in m ? target.length : target.indexOf(String(over.id))
    if (index < 0) index = target.length
    target.splice(index, 0, activeKey)
    setDrag({ ...m, [from]: m[from].filter((id) => id !== activeKey), [to]: target })
  }

  function onDragEnd({ active, over }: DragEndEvent) {
    const m = dragItemsRef.current ?? baseItems
    setActiveId(null)
    setDrag(null)
    const task = taskById.get(String(active.id))
    if (!over || !task) return

    const container = findContainer(active.id, m)
    if (!container) return
    let order = m[container]
    const overKey = String(over.id)
    if (findContainer(over.id, m) === container && !(overKey in m)) {
      const from = order.indexOf(task.id)
      const to = order.indexOf(overKey)
      if (from !== to) order = arrayMove(order, from, to)
    }

    const i = order.indexOf(task.id)
    const prev = taskById.get(order[i - 1])?.position
    const next = taskById.get(order[i + 1])?.position
    const unchanged =
      container === task.column_id &&
      (prev === undefined || prev < task.position) &&
      (next === undefined || next > task.position)
    if (unchanged) return
    board.updateTask(task.id, { column_id: container, position: positionBetween(prev, next) })
  }

  const editingTask = editingTaskId ? taskById.get(editingTaskId) : undefined
  const activeTask = activeId ? taskById.get(activeId) : undefined

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <img src="/favicon.svg" alt="" width={28} height={28} />
          <h1>Kanban</h1>
        </div>
        <input
          className="search"
          type="search"
          placeholder="Filter tasks"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <button
          className={`status status-${board.status}`}
          title={`${STATUS_LABEL[board.status]} — tap to sync now`}
          onClick={() => void board.refresh()}
        >
          <span className="dot" />
          <span className="status-text">{STATUS_LABEL[board.status]}</span>
        </button>
        <button className="icon" title={email ? `Sign out ${email}` : 'Sign out'} onClick={() => void supabase.auth.signOut()}>
          ⎋
        </button>
      </header>

      {board.error && (
        <div className="banner" role="alert">
          {board.error}
          <button className="icon" aria-label="Dismiss" onClick={board.clearError}>
            ✕
          </button>
        </div>
      )}

      <DndContext
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={onDragStart}
        onDragOver={onDragOver}
        onDragEnd={onDragEnd}
        onDragCancel={() => {
          setActiveId(null)
          setDrag(null)
        }}
      >
        <main className="board">
          {sortedColumns.map((col) => (
            <BoardColumn
              key={col.id}
              column={col}
              tasks={(items[col.id] ?? []).map((id) => taskById.get(id)).filter((t): t is Task => !!t)}
              onAddTask={(title) => board.addTask(col.id, title)}
              onOpenTask={(t) => setEditingTaskId(t.id)}
              onEditColumn={() => setEditingColumn(col)}
            />
          ))}
          <button className="add-column" onClick={() => setEditingColumn('new')}>
            + Add column
          </button>
        </main>
        <DragOverlay>{activeTask && <TaskCardView task={activeTask} dragging />}</DragOverlay>
      </DndContext>

      {editingTask && (
        <TaskEditor
          task={editingTask}
          columns={sortedColumns}
          onSave={(patch) => board.updateTask(editingTask.id, patch)}
          onDelete={() => board.deleteTask(editingTask.id)}
          onClose={() => setEditingTaskId(null)}
        />
      )}

      {editingColumn && (
        <ColumnEditor
          column={editingColumn === 'new' ? null : editingColumn}
          taskCount={editingColumn === 'new' ? 0 : tasks.filter((t) => t.column_id === editingColumn.id).length}
          isFirst={editingColumn !== 'new' && sortedColumns[0]?.id === editingColumn.id}
          isLast={editingColumn !== 'new' && sortedColumns.at(-1)?.id === editingColumn.id}
          onSave={(title, wip) =>
            editingColumn === 'new'
              ? board.addColumn(title, wip)
              : board.updateColumn(editingColumn.id, { title, wip_limit: wip })
          }
          onMove={(dir) => {
            if (editingColumn !== 'new') board.moveColumn(editingColumn.id, dir)
          }}
          onClear={() => editingColumn !== 'new' && board.clearColumn(editingColumn.id)}
          onDelete={() => editingColumn !== 'new' && board.deleteColumn(editingColumn.id)}
          onClose={() => setEditingColumn(null)}
        />
      )}
    </div>
  )
}
