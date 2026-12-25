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
  finishing: Task[]
  pendingFirst: boolean
}

// Manual order remains the tie-breaker within each group. Detail and reorder
// comparisons use all cards, even while completed cards leave the main board.
export function orderedDay(tasks: Task[], date: string, pendingFirst: boolean, finishing: Task[] = []) {
  const items = tasks.filter(t => t.date === date)
  if (!date || !pendingFirst) return items
  const rank = (t: Task) => Number(t.done && !finishing.some(item => item.id === t.id))
  return items.sort((a, b) => rank(a) - rank(b))
}

export function boardData(stored: Planner, options: BoardOptions) {
  const { cursor, view, filter, hideDone, finishing, pendingFirst } = options
  const categories = categoryOptions(stored)
  const category = findCategory(categories, filter)?.id ?? 'all'
  const categoryFor = (id: Category) => findCategory(categories, id) ?? categories[0]
  const week = weekOf(cursor)
  const weekly = view === 'week'
  const daily = view === 'day'
  const dates = view === 'month' ? monthOf(cursor) : week
  const isInPeriod = (date: string) => daily ? date === cursor : weekly ? week.includes(date) : date.slice(0, 7) === cursor.slice(0, 7)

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

  const visible = tasks.filter(t => (category === 'all' || t.category === category) &&
    (!hideDone || !t.done || finishing.some(item => item.id === t.id)))
  const dayTasks = (date: string) => orderedDay(visible, date, pendingFirst && !hideDone, finishing)
  const detailTasks = (date: string) => orderedDay(tasks, date, pendingFirst)
  const firstAt = (date: string) => date
    ? orderedDay(tasks, date, pendingFirst && !hideDone, finishing)[0]?.id
    : pool[0]?.task.id

  return {
    projected, categories, category, categoryFor, week, dates, weekly, daily, byId, nextById, active,
    pool, scheduleTasks, dayTasks, detailTasks, stops, isInPeriod, hasExamples, firstAt, pendingFirst,
  } as const
}
