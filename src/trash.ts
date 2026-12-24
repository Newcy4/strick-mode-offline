import type { Planner } from './goals'
import type { Task } from './planner'
import { applies, count, deleteOnce } from './repeats'

export type DeletedTask = {
  id: string
  deletedAt: number
  task: Task
  index: number
  previousDate?: string
}

const retention = 7 * 24 * 60 * 60 * 1000
export const expiresAt = (item: DeletedTask) => item.deletedAt + retention

export function pruneTrash(data: Planner, now = Date.now()): Planner {
  if (!data.trash?.some(item => expiresAt(item) <= now)) return data
  return { ...data, trash: data.trash.filter(item => expiresAt(item) > now) }
}

// Undo uses full board snapshots. Keep edits made since the last deletion,
// stopping before any snapshot that could bring a purged task back.
export function historyAfterEmpty(history: Planner[], items: DeletedTask[]): Planner[] {
  const removed = new Set(items.map(item => item.id))
  const kept: Planner[] = []
  for (let i = history.length - 1; i >= 0; i--) {
    const snapshot = history[i]
    const before = snapshot.trash ?? []
    const trash = before.filter(item => !removed.has(item.id))
    if (before.length - trash.length !== removed.size) break
    kept.push({ ...snapshot, trash })
  }
  return kept.reverse()
}

export function recycle(data: Planner, taskId: string, now = Date.now()): Planner {
  const index = data.tasks.findIndex(t => t.id === taskId)
  if (index < 0) return data
  const task = data.tasks[index]
  const next = deleteOnce(data, task)
  if (next === data) return data
  // Several deleted steps of one deferral chain share the same logical task ID.
  const item: DeletedTask = {
    id: crypto.randomUUID(), deletedAt: now, task, index,
    previousDate: task.previousId ? data.tasks.find(t => t.id === task.previousId)?.date : undefined,
  }
  return { ...next, trash: [item, ...(data.trash ?? [])] }
}

export function recover(data: Planner, id: string, now = Date.now()) {
  const trash = data.trash ?? []
  const item = trash.find(entry => entry.id === id)
  if (!item || expiresAt(item) <= now) return
  const { task } = item
  const tasks = data.tasks.slice()
  const current = tasks.find(t => t.id === task.id)
  const repeat = task.repeat
  let restored = task
  let skipped = data.skipped

  if (task.previousId && current && !current.cancellation && !current.done && current.date === item.previousDate &&
      !tasks.some(t => t.id === task.previousId || t.previousId === current.id)) {
    // deleteOnce promoted the preceding card to the logical ID. Lock it again,
    // preserving its current fields and returning its original snapshot ID.
    tasks[tasks.indexOf(current)] = { ...current, id: task.previousId, repeat: undefined }
    restored = { ...task, repeat: current.repeat }
  } else if (!task.previousId && !current && repeat && skipped.includes(task.id) &&
      data.rules.some(rule => rule.id === repeat.id && applies(rule, repeat.week) && repeat.slot < count(rule))) {
    skipped = skipped.filter(key => key !== task.id)
  } else if (current || task.previousId || repeat || skipped.includes(task.id)) {
    // The previous step was moved/completed, or the rule no longer has this slot.
    // Keep the deleted work without overwriting the new arrangement.
    restored = { ...task, id: crypto.randomUUID(), previousId: undefined, deferral: undefined, repeat: undefined }
  }

  tasks.splice(item.index, 0, restored)
  return {
    data: { ...data, tasks, skipped, trash: trash.filter(entry => entry.id !== id) },
    task: restored,
    detached: restored.id !== task.id,
  }
}
