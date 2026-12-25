import { replaceReferences } from './references'
import { inRepeatWeek, occurrence } from './repeats'
import { activeTasks } from './planner'
import type { Goal, GoalIcon, Planner, Task } from './model'
import { weekOf } from './date'

// Accept one emoji, including flags, skin tones and joined sequences.
export const emojiPattern = /^(?:\p{Regional_Indicator}{2}|[0-9#*]\uFE0F?\u20E3|\p{Extended_Pictographic}\uFE0F?\p{Emoji_Modifier}?(?:\u200D\p{Extended_Pictographic}\uFE0F?\p{Emoji_Modifier}?)*)$/u

export function goalStats(goal: Goal, tasks: Task[], cursor: string) {
  const week = weekOf(cursor)
  const inPeriod = (date: string) => goal.cycle === 'total' ||
    (goal.cycle === 'week' ? week.includes(date) : date.slice(0, 7) === cursor.slice(0, 7))
  const linked = activeTasks(tasks).filter(t => t.goalId === goal.id && (t.date ? inPeriod(t.date) : inRepeatWeek(t, week[0])))
  const value = goal.manual?.value ?? linked.filter(t => t.date && t.done).length
  const percent = Math.min(100, value / goal.target * 100)
  const unit = goal.manual?.unit ?? '项'
  const period = goal.cycle === 'week' ? week[0].slice(5).replace('-', '/') + ' – ' + week[6].slice(5).replace('-', '/')
    : goal.cycle === 'month' ? cursor.slice(0, 7).replace('-', '/') : '全部时间'
  return { linked, value, unit, percent, period }
}

export function addGoal(data: Planner, goal: Goal): Planner {
  return { ...data, goals: [goal, ...data.goals] }
}

export function updateGoal(data: Planner, goal: Goal): Planner {
  return { ...data, goals: data.goals.map(g => g.id === goal.id ? goal : g) }
}

export function setGoalIcon(data: Planner, id: string, icon?: GoalIcon): Planner {
  const goal = data.goals.find(g => g.id === id)
  return goal ? updateGoal(data, { ...goal, icon, demo: false }) : data
}

export function advanceGoal(data: Planner, id: string): Planner {
  const goal = data.goals.find(g => g.id === id)
  if (!goal?.manual) return data
  return updateGoal(data, { ...goal, manual: { value: goal.manual.value + 1, unit: goal.manual.unit }, demo: false })
}

export function reorderGoals(data: Planner, ids: string[]): Planner {
  const positions = new Map(ids.map((id, index) => [id, index]))
  const rank = (g: Goal) => positions.get(g.id) ?? ids.length
  return { ...data, goals: [...data.goals].sort((a, b) => rank(a) - rank(b)) }
}

export function pinGoal(data: Planner, id: string) {
  return reorderGoals(data, [id])
}

export function removeGoal(data: Planner, id: string): Planner {
  return {
    ...data, goals: data.goals.filter(g => g.id !== id),
    ...replaceReferences(data, item => item.goalId === id, { goalId: undefined }),
  }
}

function tasksInScope(tasks: Task[], cursor: string) {
  const monday = weekOf(cursor)[0]
  return activeTasks(tasks).filter(t => inRepeatWeek(t, monday))
}

export function linkableTasks(tasks: Task[], goalId: string, cursor: string) {
  return tasksInScope(tasks, cursor).filter(t => !t.goalId || t.goalId === goalId)
}

export function setGoalLinks(data: Planner, goalId: string, cursor: string, selected: ReadonlySet<string>): Planner {
  if (!data.goals.some(goal => goal.id === goalId)) return data
  const available = new Set(linkableTasks(data.tasks, goalId, cursor))
  const tasks = data.tasks.map(task => {
    if (!available.has(task) || selected.has(task.id) === (task.goalId === goalId)) return task
    return occurrence(task, { goalId: selected.has(task.id) ? goalId : undefined })
  })
  return { ...data, tasks }
}

// Unlike the batch picker, a direct drop can move a task between goals.
export function linkTask(data: Planner, taskId: string, goalId: string): Planner {
  if (!data.goals.some(goal => goal.id === goalId)) return data
  return { ...data, tasks: data.tasks.map(t => t.id === taskId ? occurrence(t, { goalId }) : t) }
}
