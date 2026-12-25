import { categoryOptions } from './categories'
import { latestTasks, priorCards, taskMinutes } from './planner'
import { project } from './repeats'
import type { Planner, Task } from './domain/model'
import { dayNumber, monthNumber, monthOf, weekOf } from './domain/date'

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

// Each locked date is one missed plan. Attribute it to that date even if
// the latest arrangement is outside the period or back in the pool.
function deferralReport(cards: Task[], latest: Task[], dates: string[]) {
  const byId = new Map(cards.map(t => [t.id, t]))
  const rows = latest.flatMap(task => {
    if (!task.previousId) return []
    const history = priorCards(task, byId)
    // Legacy backups may contain intermediate pool stops without a date.
    const dated = history.filter(t => t.date)
    const missed = dated.filter(t => dates.includes(t.date))
    if (!missed.length) return []
    return [{ task, count: missed.length, total: dated.length, from: missed[0].date, stops: [...history, task] }]
  }).sort((a, b) => b.count - a.count || Number(a.task.done) - Number(b.task.done) || a.from.localeCompare(b.from))
  return {
    rows,
    count: rows.reduce((sum, row) => sum + row.count, 0),
    done: rows.filter(row => row.task.done).length,
  }
}

export function report(data: Planner, date: string, weekly: boolean, completedOnly = true) {
  // Recurrences are generated for complete weeks. Clip the calendar padding
  // afterwards so adjacent months and unscheduled copies never enter totals.
  const calendar = weekly ? weekOf(date) : monthOf(date)
  const dates = weekly ? calendar : calendar.filter(d => d.slice(0, 7) === date.slice(0, 7))
  const cards = project(data, calendar).tasks
  const latest = latestTasks(cards)
  const deferrals = deferralReport(cards, latest, dates)
  const tasks = latest.filter(t => !t.cancellation && dates.includes(t.date))
    .sort((a, b) => a.date.localeCompare(b.date))
  const all = group('all', '全部安排', tasks)
  const days = dates.map(d => group(d, monthNumber(d) + '月' + dayNumber(d) + '日', tasks.filter(t => t.date === d)))
  const active = days.filter(day => day.done)
  const categories = categoryOptions(data)
  const categoryTasks = completedOnly ? tasks.filter(t => t.done) : tasks
  const byCategory = categories.map(c => ({
    ...group(c.id, c.label, categoryTasks.filter(t => t.category === c.id)), tone: c.tone,
  })).sort((a, b) => Number(!a.total) - Number(!b.total))
  const byGoal = data.goals.map(g => ({
    ...group('goal:' + g.id, g.title, tasks.filter(t => t.goalId === g.id)), icon: g.icon,
  }))
    .filter(g => g.total)
  const missing = tasks.filter(t => !taskMinutes(t)).length
  const recorded = tasks.filter(t => t.done && t.actual)
  const paired = recorded.filter(t => t.minutes > 0)
  const comparison = {
    ...group('comparison', '预计与实际', paired),
    estimate: paired.reduce((sum, t) => sum + t.minutes, 0),
  }
  return { dates, all, days, active, categories, byCategory, byGoal, missing, recorded: recorded.length, deferrals, comparison }
}
