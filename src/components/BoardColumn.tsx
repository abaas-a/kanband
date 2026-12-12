import { useState } from 'react'
import type { FormEvent } from 'react'
import { useDroppable } from '@dnd-kit/core'
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable'
import type { Column, Task } from '../lib/types'
import { SortableTaskCard } from './TaskCard'

interface Props {
  column: Column
  tasks: Task[]
  onAddTask: (title: string) => void
  onOpenTask: (task: Task) => void
  onEditColumn: () => void
}

export function BoardColumn({ column, tasks, onAddTask, onOpenTask, onEditColumn }: Props) {
  const { setNodeRef, isOver } = useDroppable({ id: column.id })
  const [adding, setAdding] = useState(false)
  const [draft, setDraft] = useState('')
  const overLimit = column.wip_limit !== null && tasks.length > column.wip_limit

  function submit(e: FormEvent) {
    e.preventDefault()
    const title = draft.trim()
    if (title) onAddTask(title)
    setDraft('') // stay open so several tasks can be added in a row
  }

  return (
    <section className={`column${isOver ? ' over' : ''}${overLimit ? ' over-limit' : ''}`}>
      <header className="column-header">
        <h2>{column.title}</h2>
        <span className="count" title={column.wip_limit ? 'Tasks / WIP limit' : 'Tasks'}>
          {tasks.length}
          {column.wip_limit !== null && `/${column.wip_limit}`}
        </span>
        <button className="icon" aria-label={`Edit column ${column.title}`} onClick={onEditColumn}>
          ⋯
        </button>
      </header>

      <div ref={setNodeRef} className="column-body">
        <SortableContext items={tasks.map((t) => t.id)} strategy={verticalListSortingStrategy}>
          {tasks.map((t) => (
            <SortableTaskCard key={t.id} task={t} onOpen={() => onOpenTask(t)} />
          ))}
        </SortableContext>
        {tasks.length === 0 && !adding && <p className="empty">Drop tasks here</p>}
      </div>

      {adding ? (
        <form className="add-task" onSubmit={submit}>
          <input
            autoFocus
            placeholder="Task title"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => e.key === 'Escape' && setAdding(false)}
            onBlur={() => !draft.trim() && setAdding(false)}
          />
          <div className="row">
            <button className="primary">Add</button>
            <button type="button" onClick={() => setAdding(false)}>
              Done
            </button>
          </div>
        </form>
      ) : (
        <button className="add-btn" onClick={() => setAdding(true)}>
          + Add task
        </button>
      )}
    </section>
  )
}
