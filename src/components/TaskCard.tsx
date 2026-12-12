import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import type { Task } from '../lib/types'

const today = () => new Date().toISOString().slice(0, 10)

function formatDue(date: string) {
  const d = new Date(`${date}T00:00:00`)
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

export function TaskCardView({ task, dragging, onOpen }: { task: Task; dragging?: boolean; onOpen?: () => void }) {
  const overdue = task.due_date !== null && task.due_date < today()
  const dueToday = task.due_date === today()
  return (
    <div className={`card${dragging ? ' dragging' : ''}`} onClick={onOpen}>
      {task.priority && <span className={`prio prio-${task.priority}`} title={`${task.priority} priority`} />}
      <div className="card-title">{task.title}</div>
      {(task.due_date || task.notes) && (
        <div className="card-meta">
          {task.due_date && (
            <span className={`due${overdue ? ' overdue' : dueToday ? ' today' : ''}`}>
              {dueToday ? 'Today' : formatDue(task.due_date)}
            </span>
          )}
          {task.notes && <span title="Has notes">≡</span>}
        </div>
      )}
    </div>
  )
}

export function SortableTaskCard({ task, onOpen }: { task: Task; onOpen: () => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: task.id })
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.35 : 1 }}
      className="sortable"
      {...attributes}
      {...listeners}
    >
      <TaskCardView task={task} onOpen={onOpen} />
    </div>
  )
}
