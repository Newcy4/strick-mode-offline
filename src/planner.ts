import { occurrence } from './repeats'
import { priorityNames, type ActualTime, type Category, type Planner, type PlanRecord, type Task } from './domain/model'
import { elapsed, weekOf, weekday } from './domain/date'

export type PlanChange = { kind: 'defer'; date: string; reason: string } | { kind: 'cancel'; reason: string }
export const reasonLimit = 200

export function validPriority(value: unknown) {
  return value === undefined || (typeof value === 'string' && Object.hasOwn(priorityNames, value))
}

export type View = 'day' | 'week' | 'month'

export function taskMinutes(task: Task) {
  return (task.done && task.actual && elapsed(task.actual)) || task.minutes
}

export function isOverdue(task: Task, today: string) {
  return !task.done && !task.cancellation && !!task.date && task.date < today
}

export function validPlanRecords(task: Task) {
  const valid = (record: PlanRecord) => record != null && Number.isSafeInteger(record.at) &&
    record.at >= 0 && record.at <= 8640000000000000 && typeof record.reason === 'string' && record.reason.length <= reasonLimit
  return (task.deferral === undefined || (!!task.previousId && valid(task.deferral))) &&
    (task.cancellation === undefined || (!task.done && valid(task.cancellation)))
}

// Keeping the same date is always valid, even for edits and sorting after midnight.
export function canSchedule(task: Task, date: string, today: string) {
  return !task.cancellation && (!task.previousId || !date || date === task.date || date >= today)
}

// Each card stays in its own queue. A card is locked exactly while it has
// a successor, so removing the tail never needs a second state update.
export function successors(tasks: Task[]) {
  const next = new Map<string, Task>()
  for (const task of tasks) if (task.previousId) next.set(task.previousId, task)
  return next
}

export function latestTasks(tasks: Task[], next = successors(tasks)) {
  return tasks.filter(t => !next.has(t.id))
}

export function activeTasks(tasks: Task[]) {
  return latestTasks(tasks).filter(t => !t.cancellation)
}

export function priorCards(task: Task, byId: Map<string, Task>) {
  const previous: Task[] = []
  while (task.previousId) {
    const parent = byId.get(task.previousId)
    if (!parent || previous.length >= byId.size) throw new Error('推迟记录缺失或循环引用。')
    previous.push(parent)
    task = parent
  }
  return previous.reverse()
}

// Keep the logical ID (including a recurring occurrence's slot) on the
// active card. Historical snapshots must never generate more occurrences.
function snapshot(task: Task): Task {
  return { ...task, id: crypto.randomUUID(), repeat: undefined }
}

// Older backups have dates only, so place reconstructed cards next to the
// task in storage, using the best available title, category and estimate.
export function expandHistory(tasks: Task[]): Task[] {
  const cards = tasks.flatMap((item: Task & { deferredFrom?: string[] }) => {
    if (!item.deferredFrom) return [item]
    const { deferredFrom, ...task } = item
    const history = deferredFrom.map(date => {
      const previous = snapshot({ ...task, date, done: false, actual: undefined })
      task.previousId = previous.id
      return previous
    })
    return [...history, task]
  })
  const byId = new Map(cards.map(t => [t.id, t]))
  const locked = new Set<string>()
  for (const task of cards) {
    if (task.previousId === undefined) continue
    const previous = byId.get(task.previousId)
    if (!previous || previous.repeat || previous.cancellation || previous.date === task.date || locked.has(previous.id)) {
      throw new Error('推迟记录中的前序任务无效或有多个后续任务。')
    }
    locked.add(previous.id)
  }
  // With at most one successor per card, only a cycle has no reachable tail.
  let visited = 0
  for (const task of cards) {
    if (!locked.has(task.id)) visited += 1 + priorCards(task, byId).length
  }
  if (visited !== cards.length) throw new Error('推迟记录存在循环引用。')
  return cards
}

// Both drag/drop and the editor use this transition. Save the old fields
// before applying edits, even if date and title changed in the same save.
export function move(tasks: Task[], id: string, date: string, today: string,
  { before, edited, deferReason }: { before?: string; edited?: Task; deferReason?: string } = {}) {
  const source = tasks.findIndex(t => t.id === id)
  const task = tasks[source]
  if (!task || before === id || !canSchedule(task, date, today) || tasks.some(t => t.previousId === id)) return tasks
  // An explicit deferral is allowed before the deadline, but must move forward.
  if (deferReason !== undefined && (task.done || (date ? date <= task.date || date < today : !task.date))) return tasks
  const next = { ...(edited ?? task), date }
  const changed = task.date !== date
  if ((edited || changed) && task.repeat) next.repeat = { ...task.repeat, adjusted: true }
  if (edited && !changed) return tasks.map(t => t === task ? next : t)

  // Ordinary moves of an unexpired arrangement still share one record.
  const defer = deferReason !== undefined || (isOverdue(task, today) && (!date || date >= today))
  const result = tasks.slice()
  if (defer) {
    const previous = snapshot(task)
    result[source] = previous
    next.previousId = previous.id
    next.deferral = { at: Date.now(), reason: deferReason?.trim() ?? '' }
  } else {
    result.splice(source, 1)
  }
  // The editor keeps the existing array position among unrelated tasks.
  const index = edited && deferReason === undefined ? source : result.findIndex(t => t.id === before && t.date === date)
  result.splice(index < 0 ? result.length : index, 0, next)
  // Earlier versions also locked future dates and pool stops. Moving back
  // onto that exact stop must not leave two adjacent cards on the same date.
  if (changed && !defer && task.previousId) {
    const previous = result.findIndex(t => t.id === task.previousId && t.date === date)
    if (previous >= 0) {
      next.previousId = result[previous].previousId
      next.deferral = result[previous].deferral
      result.splice(previous, 1)
    }
  }
  return result
}

export function saveTask(data: Planner, draft: Task, today: string): Planner {
  const tasks = draft.id ? move(data.tasks, draft.id, draft.date, today, { edited: draft })
    : [...data.tasks, { ...draft, id: crypto.randomUUID() }]
  return { ...data, tasks }
}

// Completion alone does not mark a generated task as personally adjusted.
export function setCompletion(data: Planner, id: string, done: boolean, actual?: ActualTime): Planner {
  const current = data.tasks.find(t => t.id === id)
  if (!current || current.cancellation) return data
  const recorded = done ? actual : undefined
  const tasks = data.tasks.map(t => t.id === id
    ? { ...t, done, actual: recorded, demo: recorded ? false : t.demo } : t)
  return { ...data, tasks }
}

export function changeTaskPlan(data: Planner, task: Task, change: PlanChange, today: string, before?: string): Planner {
  if (task.done || task.cancellation || data.tasks.some(t => t.previousId === task.id)) return data
  if (change.kind === 'cancel') {
    const cancellation = { at: Date.now(), reason: change.reason.trim() }
    return { ...data, tasks: data.tasks.map(t => t.id === task.id ? occurrence(task, { cancellation }) : t) }
  }
  const tasks = move(data.tasks, task.id, change.date, today, { before, edited: task, deferReason: change.reason })
  return tasks === data.tasks ? data : { ...data, tasks }
}

export function restoreCancelled(data: Planner, id: string): Planner {
  return { ...data, tasks: data.tasks.map(t => t.id === id ? { ...t, cancellation: undefined } : t) }
}

export function examples(today: string): Task[] {
  const week = weekOf(today)
  const rows: [number, string, Category, number][] = [
    [-1, '整理旅行照片', 'life', 45],
    [-1, '阅读《设计心理学》', 'study', 30],
    [-1, '更新个人作品集', 'work', 60],
    [-1, '游泳训练', 'health', 45],
    [-1, '给绿植换盆', 'life', 20],
    [0, '周会准备', 'work', 30],
    [0, '英语听力', 'study', 20],
    [0, '慢跑 3 公里', 'health', 30],
    [1, '梳理产品需求', 'work', 60],
    [1, '界面设计', 'work', 90],
    [1, '力量训练', 'health', 45],
    [1, '读书笔记', 'study', 30],
    [2, '晨间拉伸', 'health', 15],
    [2, '项目评审', 'work', 60],
    [2, '采购食材', 'life', 30],
    [3, '学习 React', 'study', 45],
    [3, '整理设计稿', 'work', 60],
    [4, '项目复盘', 'work', 45],
    [4, '羽毛球', 'health', 60],
    [4, '和朋友聚餐', 'life', 90],
    [5, '公园骑行', 'health', 90],
    [5, '看一场电影', 'fun', 120],
    [6, '家庭大扫除', 'life', 60],
    [6, '每周回顾', 'study', 30],
  ]
  return rows.map(([day, title, category, minutes], i) => ({
    id: 'sample-' + i, title, category, minutes, date: week[day] || '',
    done: day >= 0 && (day < weekday(today) || (day === weekday(today) && rows[i - 1][0] !== day)),
    demo: true, notes: '',
  }))
}
