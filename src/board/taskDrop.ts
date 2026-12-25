import type { Planner, Task } from '../domain/model'
import { linkTask } from '../domain/goals'
import { canSchedule, move } from '../domain/planner'
import { planAt, type Gesture } from '../domain/timeline'
import { orderedDay, type boardData } from './boardData'

export type TaskTarget = { zone: string; date: string; before?: string; minute?: number }
type DropResult =
  | { kind: 'blocked' }
  | { kind: 'create'; draft: Task }
  | { kind: 'goal'; next: Planner; title: string }
  | { kind: 'time'; next: Planner; start?: string }
  | { kind: 'move'; next: Planner }

export function taskDrop(board: ReturnType<typeof boardData>, task: Task, target: TaskTarget, today: string,
  gesture?: Gesture): DropResult | undefined {
  const { projected, byId, pool, pendingFirst } = board
  const { tasks, goals } = projected
  const { minute, zone, date } = target
  // A storage event can replace the board between pointerdown and release.
  // Never write a stale copy or move a different step of the same task.
  if (task.id) {
    const latest = byId.get(task.id)
    if (!latest || latest.cancellation || latest.date !== task.date ||
      latest.previousId !== task.previousId || latest.done !== task.done || board.nextById.has(task.id)) return
    task = latest
  }
  if (!canSchedule(task, date, today)) return { kind: 'blocked' }

  if (minute !== undefined || zone === 'untimed') {
    if (task.done) return
    const plan = minute === undefined ? { plannedStart: undefined, minutes: task.minutes } : planAt(task, minute, gesture)
    if (gesture?.kind === 'create') return { kind: 'create', draft: { ...task, ...plan } }
    if (date === task.date && task.plannedStart === plan.plannedStart && task.minutes === plan.minutes) return
    const edited = { ...task, ...plan, demo: false }
    const next = move(tasks, task.id, date, today, { edited })
    return { kind: 'time', next: { ...projected, tasks: next }, start: plan.plannedStart }
  }
  if (zone.startsWith('goal:')) {
    const goal = goals.find(g => 'goal:' + g.id === zone)
    if (!goal || task.goalId === goal.id) return
    return { kind: 'goal', next: linkTask(projected, task.id, goal.id), title: goal.title }
  }

  // Before the first completed card means the end of the pending group.
  let { before } = target
  if (pendingFirst && date && !task.done && before && byId.get(before)?.done) before = undefined
  // Reordering within the pool moves a whole stack. Scheduling draws one copy.
  const copies = !date && !task.date ? pool.find(stack => stack.task.id === task.id)?.copies : undefined
  const next = copies
    ? copies.reduce((list, copy) => move(list, copy.id, '', today, { before }), tasks)
    : move(tasks, task.id, date, today, { before })
  if (task.date === date) {
    const ids = (list: Task[]) => orderedDay(list, date, pendingFirst).map(t => t.id).join(',')
    if (ids(tasks) === ids(next)) return
  }
  return { kind: 'move', next: { ...projected, tasks: next } }
}
