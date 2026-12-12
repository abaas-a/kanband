import { useState } from 'react'
import type { FormEvent } from 'react'
import type { Column } from '../lib/types'
import { Modal } from './Modal'

interface Props {
  column: Column | null // null = creating a new column
  taskCount: number
  isFirst: boolean
  isLast: boolean
  onSave: (title: string, wipLimit: number | null) => void
  onMove: (dir: -1 | 1) => void
  onClear: () => void
  onDelete: () => void
  onClose: () => void
}

export function ColumnEditor({ column, taskCount, isFirst, isLast, onSave, onMove, onClear, onDelete, onClose }: Props) {
  const [title, setTitle] = useState(column?.title ?? '')
  const [wip, setWip] = useState(column?.wip_limit?.toString() ?? '')

  function submit(e: FormEvent) {
    e.preventDefault()
    if (!title.trim()) return
    const n = parseInt(wip, 10)
    onSave(title.trim(), Number.isFinite(n) && n > 0 ? n : null)
    onClose()
  }

  return (
    <Modal title={column ? 'Edit column' : 'New column'} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <label>
          Name
          <input autoFocus value={title} required onChange={(e) => setTitle(e.target.value)} />
        </label>
        <label>
          WIP limit <span className="muted">(optional, max tasks before the column is flagged)</span>
          <input type="number" min={1} inputMode="numeric" value={wip} onChange={(e) => setWip(e.target.value)} />
        </label>

        {column && (
          <div className="row">
            <button type="button" disabled={isFirst} onClick={() => onMove(-1)}>
              ← Move left
            </button>
            <button type="button" disabled={isLast} onClick={() => onMove(1)}>
              Move right →
            </button>
          </div>
        )}

        <div className="row spread">
          {column ? (
            <div className="row">
              <button
                type="button"
                className="danger"
                disabled={taskCount === 0}
                onClick={() => {
                  if (confirm(`Delete all ${taskCount} tasks in "${column.title}"?`)) {
                    onClear()
                    onClose()
                  }
                }}
              >
                Clear tasks
              </button>
              <button
                type="button"
                className="danger"
                onClick={() => {
                  const msg = taskCount
                    ? `Delete "${column.title}" and its ${taskCount} tasks?`
                    : `Delete "${column.title}"?`
                  if (confirm(msg)) {
                    onDelete()
                    onClose()
                  }
                }}
              >
                Delete
              </button>
            </div>
          ) : (
            <span />
          )}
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
