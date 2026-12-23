import type { Planner } from './goals'
import { categoryOptions } from './categories'
import { activeTasks, dayNumber, monthNumber, monthOf, taskMinutes, weekOf, type Task } from './planner'
import { project } from './repeats'

const minutes = (tasks: Task[]) => tasks.reduce((sum, t) => sum + taskMinutes(t), 0)

function group(id: string, title: string, tasks: Task[]) {
  const completed = tasks.filter(t => t.done)
  const done = completed.length
  const total = tasks.length
  return {
    id, title, tasks, done, total, percent: total ? Math.round(done / total * 100) : 0,
    minutes: minutes(tasks), finished: minutes(completed),
  }
}
export type Group = ReturnType<typeof group>

export function report(data: Planner, date: string, weekly: boolean) {
  // Recurrences are generated for complete weeks. Clip the calendar padding
  // afterwards so adjacent months and unscheduled copies never enter totals.
  const calendar = weekly ? weekOf(date) : monthOf(date)
  const dates = weekly ? calendar : calendar.filter(d => d.slice(0, 7) === date.slice(0, 7))
  const tasks = activeTasks(project(data, calendar).tasks).filter(t => dates.includes(t.date))
    .sort((a, b) => a.date.localeCompare(b.date))
  const all = group('all', '全部安排', tasks)
  const days = dates.map(d => group(d, monthNumber(d) + '月' + dayNumber(d) + '日', tasks.filter(t => t.date === d)))
  const active = days.filter(day => day.done)
  const byCategory = categoryOptions(data).map(c => ({
    ...group(c.id, c.label, tasks.filter(t => t.category === c.id)), tone: c.tone,
  }))
  const byGoal = data.goals.map(g => ({
    ...group('goal:' + g.id, g.title, tasks.filter(t => t.goalId === g.id)), icon: g.icon,
  }))
    .filter(g => g.total)
  const missing = tasks.filter(t => !taskMinutes(t)).length
  const recorded = tasks.filter(t => t.done && t.actual).length
  return { dates, all, days, active, byCategory, byGoal, missing, recorded }
}
