import { categoryOptions, findCategory } from '../domain/categories'
import { addDays, monthOf, weekOf } from '../domain/date'
import type { Category, Planner, Task } from '../domain/model'
import { activeTasks, latestTasks, priorCards, successors, type View } from '../domain/planner'
import { project, scopedPool, stackPool } from '../domain/repeats'

type BoardOptions = {
  cursor: string
  view: View
  filter: Category | 'all'
  hideDone: boolean
  finishing: ReadonlySet<string>
  pendingFirst: boolean
}

// Sort a fresh list, preserving manual order within each group.
function sortDay(items: Task[], finishing?: ReadonlySet<string>) {
  const rank = (t: Task) => Number(t.done && !finishing?.has(t.id))
  return items.sort((a, b) => rank(a) - rank(b))
}

export function orderedDay(tasks: Task[], date: string, pendingFirst: boolean, finishing?: ReadonlySet<string>) {
  const items = tasks.filter(t => t.date === date)
  return date && pendingFirst ? sortDay(items, finishing) : items
}

export function boardData(stored: Planner, options: BoardOptions) {
  const { cursor, view, filter, hideDone, finishing, pendingFirst } = options
  const categories = categoryOptions(stored)
  const category = findCategory(categories, filter)?.id ?? 'all'
  const categoryFor = (id: Category) => findCategory(categories, id) ?? categories[0]
  const week = weekOf(cursor)
  const weekly = view === 'week' || view === 'split'
  const daily = view === 'day' || view === 'split'
  const dates = view === 'month' ? monthOf(cursor) : week
  const isInPeriod = (date: string) => weekly ? week.includes(date) : daily ? date === cursor : date.slice(0, 7) === cursor.slice(0, 7)

  // Only a user action may commit the instances generated for this period.
  const projected = project(stored, dates)
  const { tasks, goals } = projected
  const byId = new Map(tasks.map(t => [t.id, t]))
  const nextById = successors(tasks)
  const stops = (t: Task) => [...priorCards(t, byId), t]
  const latest = latestTasks(tasks, nextById)
  const active = latest.filter(t => !t.cancellation)
  const pool = stackPool(scopedPool(latest, cursor))
  const hasExamples = latest.some(t => t.demo) || goals.some(g => g.demo)

  // A Sunday repeat can run into Monday. Its week is for occupancy only.
  const source = daily && cursor === week[0] ? project(projected, [addDays(cursor, -7)]) : projected
  const scheduleTasks = source === projected ? active : activeTasks(source.tasks)

  // Bucket visible cards once, not once per day cell on every pointer move.
  // Detail and insertion order still include cards hidden on the main board.
  const visible = new Map<string, Task[]>()
  for (const task of tasks) {
    if (category !== 'all' && task.category !== category) continue
    if (hideDone && task.done && !finishing.has(task.id)) continue
    const group = visible.get(task.date)
    if (group) group.push(task)
    else visible.set(task.date, [task])
  }
  if (pendingFirst && !hideDone) {
    for (const [date, items] of visible) if (date) sortDay(items, finishing)
  }
  const empty: Task[] = []
  const dayTasks = (date: string) => visible.get(date) ?? empty
  const detailTasks = (date: string) => orderedDay(tasks, date, pendingFirst)
  const firstAt = (date: string) => date
    ? orderedDay(tasks, date, pendingFirst && !hideDone, finishing)[0]?.id
    : pool[0]?.task.id

  return {
    projected, categories, category, categoryFor, week, dates, weekly, daily, byId, nextById, active,
    pool, scheduleTasks, dayTasks, detailTasks, stops, isInPeriod, hasExamples, firstAt, pendingFirst,
  } as const
}
