import { useState } from 'react'
import type { FormEvent } from 'react'
import type { Column, Priority, Task } from '../lib/types'
import { Modal } from './Modal'

interface Props {
  task: Task
  columns: Column[]
  onSave: (patch: Partial<Task>) => void
  onDelete: () => void
  onClose: () => void
}

export function TaskEditor({ task, columns, onSave, onDelete, onClose }: Props) {
  const [title, setTitle] = useState(task.title)
  const [notes, setNotes] = useState(task.notes)
  const [columnId, setColumnId] = useState(task.column_id)
  const [priority, setPriority] = useState<Priority | ''>(task.priority ?? '')
  const [due, setDue] = useState(task.due_date ?? '')

  function submit(e: FormEvent) {
    e.preventDefault()
    if (!title.trim()) return
    onSave({
      title: title.trim(),
      notes,
      column_id: columnId,
      priority: priority || null,
      due_date: due || null,
    })
    onClose()
  }

  return (
    <Modal title="Edit task" onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <label>
          Title
          <input value={title} required onChange={(e) => setTitle(e.target.value)} />
        </label>
        <label>
          Notes
          <textarea rows={5} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </label>
        <div className="grid3">
          <label>
            Column
            <select value={columnId} onChange={(e) => setColumnId(e.target.value)}>
              {columns.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
          </label>
          <label>
            Priority
            <select value={priority} onChange={(e) => setPriority(e.target.value as Priority | '')}>
              <option value="">None</option>
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
            </select>
          </label>
          <label>
            Due
            <input type="date" value={due} onChange={(e) => setDue(e.target.value)} />
          </label>
        </div>
        <div className="row spread">
          <button
            type="button"
            className="danger"
            onClick={() => {
              if (confirm(`Delete "${task.title}"?`)) {
                onDelete()
                onClose()
              }
            }}
          >
            Delete
          </button>
          <div className="row">
            <button type="button" onClick={onClose}>
              Cancel
            </button>
            <button className="primary">Save</button>
          </div>
        </div>
      </form>
    </Modal>
  )
}
