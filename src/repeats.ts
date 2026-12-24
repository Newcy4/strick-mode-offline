import { addDays, weekdays, weekOf, type Task } from './planner'
import type { Planner } from './goals'

export type WeeklyRule = {
  id: string
  start: string // Mondays, end exclusive. Revisions share the same series ID.
  end?: string
  stopOn?: string // First excluded local date, independent of Monday-based revisions.
  schedule: { count: number } | { days: number[] }
  template: Pick<Task, 'title' | 'minutes' | 'plannedStart' | 'category' | 'priority' | 'goalId' | 'notes'>
}

export function description(rule: WeeklyRule) {
  const s = rule.schedule
  if ('count' in s) return '每周 ' + s.count + ' 次 · 任务池'
  return s.days.length === 7 ? '每天' : '每周' + s.days.map(d => weekdays[d]).join('、')
}

export function isOpenRule(rule: WeeklyRule, today: string) {
  return !rule.end && (!rule.stopOn || today < rule.stopOn)
}

export function applies(rule: WeeklyRule, monday: string) {
  return rule.start <= monday && (!rule.end || monday < rule.end) && (!rule.stopOn || monday < rule.stopOn)
}

export function count(rule: WeeklyRule) {
  return 'days' in rule.schedule ? rule.schedule.days.length : rule.schedule.count
}

// Pool batches are issued on Monday. Fixed days have individual cutoffs.
export function includesSlot(rule: WeeklyRule, week: string, slot: number) {
  if (!applies(rule, week) || slot >= count(rule)) return false
  return !rule.stopOn || !('days' in rule.schedule) || addDays(week, rule.schedule.days[slot]) < rule.stopOn
}

// The same week always yields the same IDs, even across year/month boundaries.
// Persist a week's generated tasks only when the user makes a change.
export function project(data: Planner, dates: string[]): Planner {
  if (!data.rules.length) return data
  const used = new Set([...data.tasks.map(t => t.id), ...data.skipped])
  const added: Task[] = []
  for (let i = 0; i < dates.length; i += 7) {
    const week = dates[i]
    for (const rule of data.rules) {
      if (!applies(rule, week)) continue
      for (let slot = 0; slot < count(rule); slot++) {
        const id = [rule.id, week, slot].join(':')
        if (used.has(id) || !includesSlot(rule, week, slot)) continue
        const date = 'days' in rule.schedule ? addDays(week, rule.schedule.days[slot]) : ''
        added.push({ ...rule.template, id, done: false, date, repeat: { id: rule.id, week, slot } })
        used.add(id)
      }
    }
  }
  if (!added.length) return data
  // The weekly pool is easy to spot even when the permanent backlog is long.
  const pending = added.filter(t => !t.date)
  const scheduled = added.filter(t => t.date)
  return { ...data, tasks: [...pending, ...data.tasks, ...scheduled] }
}

export function revise(data: Planner, previous: WeeklyRule | undefined, next: WeeklyRule | undefined, monday: string): Planner {
  if (!previous) return next ? { ...data, rules: [...data.rules, next] } : data
  const from = monday < previous.start ? previous.start : monday
  const rules = data.rules.filter(r => r.id !== previous.id || r.start !== previous.start)
  if (previous.start < from) rules.push({ ...previous, end: from })
  if (next) rules.push({ ...next, start: from })

  const tasks = data.tasks.flatMap(t => {
    const r = t.repeat
    if (!r || r.id !== previous.id || r.week < from || !applies(previous, r.week)) return [t]
    // Drop only untouched copies. An actual completion or a personal adjustment
    // survives stopping a series or reducing its weekly count.
    if (!t.done && !t.cancellation && !r.adjusted && !t.previousId) return []
    if (next && includesSlot(next, r.week, r.slot)) return [t]
    return [{ ...t, repeat: undefined, id: crypto.randomUUID() }]
  })
  return { ...data, rules, tasks }
}

export function occurrence(task: Task, patch: Partial<Task>): Task {
  const updated = { ...task, ...patch }
  return task.repeat ? { ...updated, repeat: { ...task.repeat, adjusted: true } } : updated
}

export function deleteOnce(data: Planner, task: Task): Planner {
  if (data.tasks.some(t => t.previousId === task.id)) return data
  const tasks = data.tasks.filter(t => t.id !== task.id)
  if (task.previousId) {
    return {
      ...data,
      tasks: tasks.map(t => t.id === task.previousId
        ? { ...t, id: task.id, repeat: task.repeat } : t),
    }
  }
  return {
    ...data,
    tasks,
    skipped: task.repeat ? [...data.skipped, task.id] : data.skipped,
  }
}

// A deferred occurrence keeps its original ID, but can be picked up in a
// later week without getting buried in that week's stack.
export function inRepeatWeek(task: Task, monday: string) {
  if (!task.repeat) return true
  if (task.previousId) return !task.date || weekOf(task.date)[0] === monday
  return task.repeat.week === monday
}

export function scopedPool(tasks: Task[], cursor: string) {
  const monday = weekOf(cursor)[0]
  return tasks.filter(t => !t.date && inRepeatWeek(t, monday))
}

// Only group identical pending copies. An edited copy remains individually visible.
export function stackPool(tasks: Task[]) {
  const stacks = new Map<string, { task: Task; copies: Task[] }>()
  for (const task of tasks) {
    const key = task.repeat && !task.previousId && !task.date && !task.done && !task.cancellation ? JSON.stringify([
      task.repeat.id, task.repeat.week, task.title, task.goalId, task.category, task.priority, task.notes, task.minutes, task.plannedStart,
    ]) : task.id
    const stack = stacks.get(key)
    if (stack) stack.copies.push(task)
    else stacks.set(key, { task, copies: [task] })
  }
  return [...stacks.values()]
}
