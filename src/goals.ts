import { replaceReferences } from './domain/references'
import { inRepeatWeek, occurrence } from './repeats'
import { pruneTrash } from './trash'
import { categoryOptions } from './categories'
import { activeTasks, latestTasks, validPlanRecords, examples, expandHistory, priorCards, validPriority } from './planner'
import { cycleNames, tones, type Goal, type GoalIcon, type Planner, type Task, type WeeklyRule } from './domain/model'
import { dateKey, weekOf } from './domain/date'

// Accept one emoji, including flags, skin tones and joined sequences.
export const emojiPattern = /^(?:\p{Regional_Indicator}{2}|[0-9#*]\uFE0F?\u20E3|\p{Extended_Pictographic}\uFE0F?\p{Emoji_Modifier}?(?:\u200D\p{Extended_Pictographic}\uFE0F?\p{Emoji_Modifier}?)*)$/u

export const storageKey = 'strick-mode.planner.v3'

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

function withExamples(tasks: Task[]): Planner {
  const samples: [Goal, number[]][] = [
    [{ id: 'exercise', title: '坚持运动', cycle: 'week', target: 4, demo: true }, [3, 7, 10, 12, 18, 20]],
    [{ id: 'design', title: '完成产品设计', cycle: 'month', target: 5, demo: true }, [8, 9, 13, 16, 17]],
    [{ id: 'reading', title: '年度阅读计划', cycle: 'total', target: 12, manual: { value: 3, unit: '本' }, demo: true }, [1, 11]],
  ]
  const linked = tasks.map(task => {
    if (!task.demo) return task
    const sample = samples.find(([, ids]) => ids.some(n => task.id === 'sample-' + n))
    return sample ? { ...task, goalId: sample[0].id } : task
  })
  const goals = samples.map(([goal]) => goal).filter(g => linked.some(t => t.goalId === g.id))
  return { tasks: linked, goals, rules: [], skipped: [] }
}

// Keep the original key untouched so the first version can still be opened.
export function readPlanner(): Planner | null {
  try {
    const stored = localStorage.getItem(storageKey) ?? localStorage.getItem('strick-mode.planner.v2')
    const old = stored === null && localStorage.getItem('strick-mode.tasks.v1')
    const data: Planner = stored !== null ? JSON.parse(stored) :
      withExamples(old ? JSON.parse(old) : examples(dateKey()))
    data.rules ??= []
    data.skipped ??= []
    if (data.customCategories && (!Array.isArray(data.customCategories) ||
        !data.customCategories.every(c => c.id.startsWith('custom-') && c.label && Object.hasOwn(tones, c.tone)))) return null
    const categories = categoryOptions(data).map(c => c.id)
    const validTemplate = (t: WeeklyRule['template']) => categories.includes(t.category) && validPriority(t.priority)
    if (data.trash !== undefined && (!Array.isArray(data.trash) || !data.trash.every(item =>
      typeof item.id === 'string' && Number.isSafeInteger(item.deletedAt) && Number.isSafeInteger(item.index) &&
      typeof item.task.title === 'string' && typeof item.task.date === 'string' && validTemplate(item.task) && validPlanRecords(item.task)))) return null
    if (Array.isArray(data.skipped) && Array.isArray(data.rules) && data.rules.every(r => validTemplate(r.template) && !('deferral' in r.template || 'cancellation' in r.template)) &&
        Array.isArray(data.tasks) && data.tasks.every(t => validTemplate(t) && validPlanRecords(t) && typeof t.date === 'string') &&
        Array.isArray(data.goals) && data.goals.every(g => g.title && g.target > 0 && g.cycle in cycleNames)) {
      data.tasks = expandHistory(data.tasks)
      return pruneTrash(data)
    }
  } catch { /* Never replace unreadable data. */ }
  return null
}

export function withoutExamples(data: Planner): Planner {
  const byId = new Map(data.tasks.map(t => [t.id, t]))
  const keep = new Set(latestTasks(data.tasks).filter(t => !t.demo).flatMap(t => [...priorCards(t, byId), t]))
  const tasks = data.tasks.filter(t => keep.has(t))
  const goals = data.goals.filter(g => !g.demo || data.rules.some(r => r.template.goalId === g.id) || tasks.some(t => t.goalId === g.id))
    .map(g => g.demo ? { ...g, demo: false } : g)
  const trash = data.trash?.map(item => item.task.goalId && !goals.some(g => g.id === item.task.goalId)
    ? { ...item, task: { ...item.task, goalId: undefined } } : item)
  return { ...data, tasks, goals, trash }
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
  const available = new Set(tasksInScope(data.tasks, cursor))
  const tasks = data.tasks.map(task => {
    if (!available.has(task) || selected.has(task.id) === (task.goalId === goalId)) return task
    return occurrence(task, { goalId: selected.has(task.id) ? goalId : undefined })
  })
  return { ...data, tasks }
}

// Unlike the batch picker, a direct drop can move a task between goals.
export function linkTask(data: Planner, taskId: string, goalId: string): Planner {
  return { ...data, tasks: data.tasks.map(t => t.id === taskId ? occurrence(t, { goalId }) : t) }
}
