import { stringList } from './storage/jsonPreference'
import { occurrence } from './repeats'
import type { CategoryOption } from './categories'
import { step, timelineTime } from './timeline'
import type { Category, Planner, Priority, Task } from './domain/model'
import { addDays, clock, dateKey, dayMinutes, isTime, minutesOf, weekday } from './domain/date'

export type DayKind = 'workday' | 'weekend'
export type TimeWindow = { start: string; end: string; categories: Category[] | 'all' }
export type ScheduleRules = {
  pendingOnly: boolean
  priorities: (Priority | 'normal')[]
  categories: Category[]
} & Record<DayKind, TimeWindow[]>

export const defaultRules: ScheduleRules = {
  pendingOnly: true,
  priorities: ['important-urgent', 'urgent', 'important', 'normal'],
  categories: ['work', 'study', 'life', 'health', 'fun'],
  workday: [
    { start: '09:00', end: '11:00', categories: ['work', 'study'] },
    { start: '14:00', end: '17:00', categories: ['work', 'study'] },
    { start: '18:00', end: '21:00', categories: ['life', 'health', 'fun'] },
  ],
  weekend: [{ start: '09:00', end: '21:00', categories: 'all' }],
}

export const dayKind = (date: string): DayKind => weekday(date) < 5 ? 'workday' : 'weekend'

export function compareWindows(a: TimeWindow, b: TimeWindow) {
  return a.start.localeCompare(b.start) || a.end.localeCompare(b.end)
}

// Older preferences may omit pendingOnly or name categories that no longer exist.
type SavedRules = {
  pendingOnly?: unknown
  priorities: string[]
  categories: string[]
} & Record<DayKind, { start: string; end: string; categories: string[] | 'all' }[]>

export function validRules(value: unknown): value is SavedRules {
  if (!value || typeof value !== 'object') return false
  const rules = value as Partial<SavedRules>
  const windows = (list: unknown) => Array.isArray(list) && list.every(w =>
    w && isTime(w.start) && isTime(w.end) && (w.categories === 'all' || stringList(w.categories)))
  return stringList(rules.priorities) && stringList(rules.categories) && windows(rules.workday) && windows(rules.weekend)
}

// Keep this order independent of the board. "All" includes categories added later.
export function scheduleRules(stored: SavedRules, categories: CategoryOption[]): ScheduleRules {
  const available = categories.map(c => c.id)
  function order<T extends string>(saved: string[], defaults: T[]) {
    const known = new Set<string>(defaults)
    return [...new Set([...saved.filter((id): id is T => known.has(id)), ...defaults])]
  }
  const isAvailable = (id: string): id is Category => available.some(c => c === id)
  const windows = (slots: SavedRules[DayKind]): TimeWindow[] => slots.map(slot => ({
    ...slot, categories: slot.categories === 'all' ? 'all' as const : slot.categories.filter(isAvailable),
  })).sort(compareWindows)
  return {
    // Settings saved before the switch was introduced must not move existing plans.
    pendingOnly: stored.pendingOnly !== false,
    priorities: order(stored.priorities, defaultRules.priorities),
    categories: order(stored.categories, [...defaultRules.categories, ...available]),
    workday: windows(stored.workday),
    weekend: windows(stored.weekend),
  }
}

export function windowError(slot: TimeWindow) {
  if (slot.end <= slot.start) return '结束时间须晚于开始时间'
  if (!slot.categories.length) return '请至少选择一个分类'
}

const roundUp = (minute: number) => Math.ceil(minute / 10) * 10
type Interval = { start: number; end: number }

function firstFree(start: number, minutes: number, busy: Interval[]) {
  let cursor = roundUp(start)
  for (const block of busy) {
    if (cursor + minutes <= block.start) break
    if (cursor < block.end) cursor = roundUp(block.end)
  }
  return cursor
}

function findStart(task: Task, windows: TimeWindow[], earliest: number, busy: Interval[]) {
  let full = Infinity
  let extended = Infinity
  for (const slot of windows) {
    if (slot.categories !== 'all' && !slot.categories.includes(task.category)) continue
    const from = Math.max(earliest, minutesOf(slot.start))
    const end = minutesOf(slot.end)
    const candidate = firstFree(from, task.minutes, busy)
    const finish = candidate + task.minutes
    if (finish <= end) full = Math.min(full, candidate)
    else if (candidate < end && finish <= Math.min(end + 10, dayMinutes)) extended = Math.min(extended, candidate)
  }
  // Prefer a complete fit later in the day to overrunning an earlier window.
  return Number.isFinite(full) ? full : extended
}

export type ScheduleResult = {
  starts: Map<string, string>
  remaining: number
  unchanged: number
  message: string
}

// Pass all active tasks, including hidden ones. Only the candidates respect the filter.
export function scheduleDay(active: Task[], date: string, filter: Category | 'all', rules: ScheduleRules,
  now = new Date()): ScheduleResult {
  const today = dateKey(now)
  const windows = rules[dayKind(date)]
  const starts = new Map<string, string>()
  const candidates = active.filter(t => t.date === date && !t.done && (!rules.pendingOnly || !t.plannedStart) &&
    (filter === 'all' || t.category === filter))
  const pending = candidates.filter(t => !t.plannedStart).length
  const skip = (message: string) => ({ starts, remaining: pending, unchanged: candidates.length - pending, message })
  if (!windows.length) return skip('请先添加可用时段')
  if (windows.some(windowError)) return skip('请检查时段的时间和分类')
  if (date < today) return skip('过去的日期不可排程')
  if (!candidates.length) return skip(rules.pendingOnly ? '没有待排的未完成任务' : '没有未完成任务')
  if (!candidates.some(t => t.minutes > 0)) return skip('请先填写任务的预计用时')

  const yesterday = addDays(date, -1)
  const original = new Map<Task, Interval>()
  for (const task of active) {
    if (task.date !== date && task.date !== yesterday) continue
    const time = timelineTime(task)
    if (!time) continue
    const start = time.start - (task.date === yesterday ? dayMinutes : 0)
    const end = start + (time.minutes || step)
    if (end > 0) original.set(task, { start, end })
  }

  // The buffer applies only to the current clock. Back-to-back tasks need no extra gap.
  const earliest = date === today ? now.getHours() * 60 + now.getMinutes() + 5 : 0
  const priority = (task: Task) => rules.priorities.indexOf(task.priority ?? 'normal')
  candidates.sort((a, b) => priority(a) - priority(b) || rules.categories.indexOf(a.category) - rules.categories.indexOf(b.category))
  const movable = new Set(candidates.filter(t => t.minutes > 0))
  let retry: boolean
  do {
    retry = false
    starts.clear()
    const busy: Interval[] = []
    for (const [task, block] of original) if (!movable.has(task)) busy.push(block)
    busy.sort((a, b) => a.start - b.start)
    for (const task of movable) {
      const start = findStart(task, windows, earliest, busy)
      const old = original.get(task)
      let block: Interval
      if (Number.isFinite(start)) {
        block = { start, end: start + task.minutes }
        // Unchanged times still occupy space, but must not mark a repeat as adjusted.
        if (start !== old?.start) starts.set(task.id, clock(start))
      } else {
        if (!old) continue
        // Overflow keeps its original slot. If another placement used it, lock
        // that slot and retry. Each retry removes one task from the movable set.
        if (busy.some(b => b.start < old.end && old.start < b.end)) {
          movable.delete(task)
          retry = true
          break
        }
        block = old
      }
      const index = busy.findIndex(b => b.start > block.start)
      busy.splice(index < 0 ? busy.length : index, 0, block)
    }
  } while (retry)

  const remaining = candidates.filter(t => !t.plannedStart && !starts.has(t.id)).length
  const unchanged = candidates.length - starts.size - remaining
  const message = [
    starts.size ? '已排程 ' + starts.size + ' 项' : remaining ? '没有合适的空档' : '',
    remaining && remaining + ' 项待定',
    unchanged && unchanged + ' 项保留原时间',
  ].filter(Boolean).join('，')
  return { starts, remaining, unchanged, message }
}

// Apply to the displayed period only. Extra tasks used to find occupied
// slots (e.g. a Sunday night repeat) are never part of this write.
export function applySchedule(data: Planner, starts: ReadonlyMap<string, string>): Planner {
  if (!starts.size) return data
  const tasks = data.tasks.map(task => {
    const plannedStart = starts.get(task.id)
    return plannedStart ? occurrence(task, { plannedStart, demo: false }) : task
  })
  return { ...data, tasks }
}
