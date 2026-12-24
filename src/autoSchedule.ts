import type { Category, CategoryOption } from './categories'
import { addDays, dateKey, isTime, weekday, type Priority, type Task } from './planner'
import { clock, dayMinutes, minutesOf, step } from './timeline'

export type DayKind = 'workday' | 'weekend'
export type TimeWindow = { start: string; end: string; categories: Category[] | 'all' }
export type ScheduleRules = {
  priorities: (Priority | 'normal')[]
  categories: Category[]
} & Record<DayKind, TimeWindow[]>

export const defaultRules: ScheduleRules = {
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

export function validRules(value: string) {
  const rules = JSON.parse(value)
  const ids = (list: unknown) => Array.isArray(list) && list.every(id => typeof id === 'string')
  const windows = (list: unknown) => Array.isArray(list) && list.every(w =>
    w && isTime(w.start) && isTime(w.end) && (w.categories === 'all' || ids(w.categories)))
  return ids(rules?.priorities) && ids(rules.categories) && windows(rules.workday) && windows(rules.weekend)
}

// Keep this order independent of the board. "All" includes categories added later.
export function scheduleRules(value: string, categories: CategoryOption[]): ScheduleRules {
  const stored: ScheduleRules = JSON.parse(value)
  const available = categories.map(c => c.id)
  function order<T>(saved: T[], defaults: T[]) {
    return [...new Set([...saved.filter(id => defaults.includes(id)), ...defaults])]
  }
  const windows = (slots: TimeWindow[]): TimeWindow[] => slots.sort(compareWindows).map(slot => ({
    ...slot, categories: slot.categories === 'all' ? 'all' : slot.categories.filter(id => available.includes(id)),
  }))
  return {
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

export type ScheduleResult = {
  starts: Map<string, string>
  remaining: number
  message: string
}

// Pass all active tasks, including hidden ones. Only the waiting list respects the filter.
export function scheduleDay(active: Task[], date: string, filter: Category | 'all', rules: ScheduleRules,
  now = new Date()): ScheduleResult {
  const today = dateKey(now)
  const windows = rules[dayKind(date)]
  const starts = new Map<string, string>()
  const waiting = active.filter(t => t.date === date && !t.plannedStart && !t.done &&
    (filter === 'all' || t.category === filter))
  const skip = (message: string) => ({ starts, remaining: waiting.length, message })
  if (!windows.length) return skip('请先添加可用时段')
  if (windows.some(windowError)) return skip('请检查时段的时间和分类')
  if (date < today) return skip('过去的日期不可排程')
  if (!waiting.length) return skip('没有待排的未完成任务')
  if (!waiting.some(t => t.minutes > 0)) return skip('请先填写任务的预计用时')

  const yesterday = addDays(date, -1)
  const busy: Interval[] = []
  for (const task of active) {
    if (!task.plannedStart || (task.date !== date && task.date !== yesterday)) continue
    const start = minutesOf(task.plannedStart) - (task.date === yesterday ? dayMinutes : 0)
    const end = start + (task.minutes || step)
    if (end > 0) busy.push({ start, end })
  }
  busy.sort((a, b) => a.start - b.start)

  // The buffer applies only to the current clock. Back-to-back tasks need no extra gap.
  const earliest = date === today ? now.getHours() * 60 + now.getMinutes() + 5 : 0
  const priority = (task: Task) => rules.priorities.indexOf(task.priority ?? 'normal')
  waiting.sort((a, b) => priority(a) - priority(b) || rules.categories.indexOf(a.category) - rules.categories.indexOf(b.category))
  for (const task of waiting) {
    if (!task.minutes) continue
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
    const start = Number.isFinite(full) ? full : extended
    if (!Number.isFinite(start)) continue
    starts.set(task.id, clock(start))
    const index = busy.findIndex(block => block.start > start)
    busy.splice(index < 0 ? busy.length : index, 0, { start, end: start + task.minutes })
  }
  const remaining = waiting.length - starts.size
  const message = starts.size ? '已排程 ' + starts.size + ' 项' + (remaining ? '，仍有 ' + remaining + ' 项待定' : '')
    : '没有能容纳待排任务的匹配时段'
  return { starts, remaining, message }
}
