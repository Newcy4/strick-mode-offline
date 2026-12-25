import { elapsed, type Task } from './planner'

export const dayMinutes = 24 * 60
export const step = 15
export type Gesture = { kind: 'move' | 'resize' | 'create'; origin: number }
type Plan = { plannedStart: string; minutes: number }

export function minuteAt(grid: HTMLElement, y: number) {
  const rect = grid.getBoundingClientRect()
  return (y - rect.top) / rect.height * dayMinutes
}

export function minutesOf(time: string) {
  return Number(time.slice(0, 2)) * 60 + Number(time.slice(3))
}

export function clock(minute: number) {
  const two = (value: number) => String(value).padStart(2, '0')
  return two(Math.floor(minute / 60)) + ':' + two(minute % 60)
}

export function range(start: number, minutes: number) {
  if (!minutes) return clock(start) + ' 起'
  const end = start + minutes
  return clock(start) + ' – ' + (end > dayMinutes ? '次日 ' + clock(end - dayMinutes) : clock(end))
}

const snap = (value: number) => Math.round(value / step) * step
export const slot = (value: number) => Math.max(0, Math.min(dayMinutes - step, snap(value)))

// Preview and commit use the same calculation. Keep the grabbed point under
// the pointer even when the timeline scrolls or the original time is off-grid.
export function planAt(task: Task, minute: number, gesture?: Gesture): Plan {
  if (gesture?.kind === 'create') {
    const anchor = slot(gesture.origin)
    const end = Math.max(0, Math.min(dayMinutes, snap(minute)))
    return { plannedStart: clock(Math.min(anchor, end)), minutes: Math.max(step, Math.abs(end - anchor)) }
  }
  if (gesture && task.plannedStart) {
    const start = minutesOf(task.plannedStart)
    const delta = minute - gesture.origin
    if (gesture.kind === 'resize') {
      const limit = Math.floor((dayMinutes - start) / step) * step
      const length = Math.min(task.minutes || step, dayMinutes - start) + delta
      return { plannedStart: task.plannedStart, minutes: Math.max(step, Math.min(limit, snap(length))) }
    }
    return { plannedStart: clock(slot(start + delta)), minutes: task.minutes }
  }
  return { plannedStart: clock(slot(minute)), minutes: task.minutes }
}

// Day view and automatic scheduling must agree on which time is occupied.
export function timelineTime(task: Task) {
  if (task.done && task.actual) {
    const minutes = elapsed(task.actual)
    if (minutes) return { start: minutesOf(task.actual.start), minutes, isActual: true }
  }
  if (task.plannedStart) return { start: minutesOf(task.plannedStart), minutes: task.minutes, isActual: false }
}

// Lay out each connected group of overlapping intervals independently.
// Back-to-back tasks can reuse a column as soon as its previous task ends.
export function layout(tasks: Task[]) {
  const events = tasks.flatMap(task => {
    const time = timelineTime(task)
    if (!time) return []
    const height = time.isActual ? time.minutes : Math.max(step, time.minutes)
    return [{ task, ...time, end: time.start + height, column: 0, columns: 1 }]
  }).sort((a, b) => a.start - b.start || b.end - a.end)
  let group = 0
  let end = 0
  const occupied: number[] = []
  function finish(until: number) {
    for (let i = group; i < until; i++) events[i].columns = occupied.length
    group = until
    occupied.length = 0
  }
  events.forEach((event, index) => {
    if (event.start >= end) finish(index)
    const free = occupied.findIndex(until => until <= event.start)
    event.column = free < 0 ? occupied.length : free
    occupied[event.column] = event.end
    end = Math.max(end, event.end)
  })
  finish(events.length)
  return events
}
