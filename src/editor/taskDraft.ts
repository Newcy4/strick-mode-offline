import { addDays, elapsed, weekOf, weekday } from '../domain/date'
import { limits } from '../domain/limits'
import type { Goal, Planner, Task, WeeklyRule } from '../domain/model'
import { activeTasks, canSchedule } from '../domain/planner'
import { project } from '../domain/repeats'

export type RepeatDraft = { previous?: WeeklyRule; goalId?: string }
export type Pattern = 'once' | 'count' | 'days'
type RepeatFields = {
  pattern: Pattern
  amount: string
  customCount: boolean
  days: number[]
  start: string
  stopOn: string
}

export function repeatDefaults(task: Task, cursor: string, goal?: Goal, draft?: RepeatDraft): RepeatFields {
  const monday = weekOf(cursor)[0]
  const previous = draft?.previous
  const schedule = previous?.schedule
  const start = previous ? (previous.start > monday ? previous.start : monday) :
    task.id ? addDays(monday, 7) : weekOf(task.date || cursor)[0]
  return {
    pattern: schedule && 'days' in schedule ? 'days' : draft ? 'count' : 'once',
    amount: schedule && 'count' in schedule ? String(schedule.count) : goalAmount(goal, '1'),
    customCount: false,
    days: schedule && 'days' in schedule ? schedule.days : [weekday(task.date || cursor)],
    start, stopOn: previous?.stopOn ?? '',
  }
}

function goalAmount(goal: Goal | undefined, fallback: string) {
  return goal?.cycle === 'week' ? String(Math.min(goal.target, limits.weeklyCount)) : fallback
}

export function followGoal(fields: RepeatFields, goal?: Goal): RepeatFields {
  if (fields.customCount) return fields
  return { ...fields, amount: goalAmount(goal, fields.amount) }
}

export function switchPattern(fields: RepeatFields, pattern: Pattern, task: Task, cursor: string, goal?: Goal): RepeatFields {
  if (fields.pattern !== 'once') return { ...fields, pattern }
  const date = task.date || cursor
  return { ...followGoal(fields, goal), pattern, start: task.id ? fields.start : weekOf(date)[0], days: [weekday(date)] }
}

export function validateDraft(task: Task, initial: Task, fields: RepeatFields, today: string, previous?: WeeklyRule) {
  const { start, stopOn, pattern, days } = fields
  const repeating = pattern !== 'once'
  const minStop = previous ? start : addDays(start, 1)
  const invalidStop = repeating && !!stopOn && stopOn < minStop
  const invalidTime = !repeating && !!task.actual && !elapsed(task.actual)
  const invalidDate = !repeating && !!task.id && !canSchedule(initial, task.date, today)
  const invalidMinutes = !Number.isInteger(task.minutes) || task.minutes < 0 || task.minutes > limits.plannedMinutes
  const canSave = !invalidStop && !invalidMinutes && !!task.title.trim() && !invalidTime && !invalidDate && (pattern !== 'days' || !!days.length)
  return { repeating, minStop, invalidStop, invalidDate, invalidMinutes, canSave }
}

export function ruleFromDraft(task: Task, fields: RepeatFields, previous?: WeeklyRule): WeeklyRule {
  const { minutes, plannedStart, priority, goalId, notes, category } = task
  const { start, stopOn, pattern, amount, days } = fields
  return {
    id: previous?.id ?? crypto.randomUUID(), start: weekOf(start)[0], stopOn: stopOn || undefined,
    schedule: pattern === 'count' ? { count: Number(amount) } : { days },
    template: { title: task.title.trim(), category, priority, minutes, plannedStart, goalId, notes },
  }
}

export function copyDraft(task: Task): Task {
  return { ...task, id: '', done: false, actual: undefined, repeat: undefined, previousId: undefined, deferral: undefined }
}

// Preserve the destination chosen in the day timeline or goal panel.
export function suggestionFields(initial: Task, suggestion: Task) {
  const { title, category, priority, notes, goalId, plannedStart, minutes } = suggestion
  return {
    title, category, priority, notes, goalId: initial.goalId ?? goalId,
    plannedStart: initial.plannedStart ?? plannedStart, minutes: initial.plannedStart ? initial.minutes : minutes,
  }
}

export function weeklySuggestions(data: Planner, today: string) {
  const week = weekOf(today)
  const tasks = activeTasks(project(data, week).tasks)
  const latest = new Map<string, Task>()
  // Later rows win ties when two tasks share the same scheduled time.
  for (const task of tasks) {
    if (!week.includes(task.date)) continue
    const key = task.title.trim().toLowerCase()
    const previous = latest.get(key)
    if (!previous || scheduledTime(task) >= scheduledTime(previous)) latest.set(key, task)
  }
  return [...latest.values()].sort((a, b) => scheduledTime(b).localeCompare(scheduledTime(a)))
}

function scheduledTime(task: Task) {
  return task.date + (task.plannedStart ?? '')
}
