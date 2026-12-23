import type { Category } from './categories'

export type ActualTime = { start: string; end: string; nextDay: boolean }

export type Task = {
  id: string
  title: string
  category: Category
  minutes: number
  plannedStart?: string
  actual?: ActualTime
  date: string // An empty date means the task is in the unscheduled pool.
  deferredFrom?: string[] // Prior stops, including '' for the pool. The current stop is always date.
  done: boolean
  notes: string
  goalId?: string
  repeat?: { id: string; week: string; slot: number; adjusted?: boolean }
  demo?: boolean
}
export type View = 'week' | 'month'
export const weekdays = ['一', '二', '三', '四', '五', '六', '日']

const pad = (value: number) => String(value).padStart(2, '0')
export const dateKey = (date = new Date()) =>
  [date.getFullYear(), pad(date.getMonth() + 1), pad(date.getDate())].join('-')
const localDate = (date: string) => new Date(date + 'T12:00:00')
export const dayNumber = (date: string) => Number(date.slice(-2))
export const monthNumber = (date: string) => Number(date.slice(5, 7))
export const monthTitle = (date: string) => date.slice(0, 4) + '年' + monthNumber(date) + '月'
export const weekday = (date: string) => (localDate(date).getDay() + 6) % 7
export function addDays(date: string, days: number) {
  const value = localDate(date)
  value.setDate(value.getDate() + days)
  return dateKey(value)
}
export function monthStart(date: string, offset = 0) {
  const value = localDate(date)
  value.setMonth(value.getMonth() + offset, 1)
  return dateKey(value)
}
export function weekOf(date: string) {
  return Array.from({ length: 7 }, (_, i) => addDays(date, i - weekday(date)))
}
export function monthOf(date: string) {
  const first = monthStart(date)
  const last = addDays(monthStart(date, 1), -1)
  const days = Math.ceil((weekday(first) + dayNumber(last)) / 7) * 7
  return Array.from({ length: days }, (_, i) => addDays(first, i - weekday(first)))
}
export function duration(minutes: number) {
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return [hours && hours + ' 小时', rest && rest + ' 分钟'].filter(Boolean).join(' ')
}

export const isTime = (s: unknown): s is string => typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s)

// Clock times are local to the scheduled day. Crossing midnight is explicit
// so that a mistyped end time cannot silently add nearly 24 hours.
export function elapsed({ start, end, nextDay }: ActualTime) {
  if (!isTime(start) || !isTime(end) || typeof nextDay !== 'boolean') return 0
  const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3))
  const diff = minutes(end) - minutes(start) + (nextDay ? 1440 : 0)
  return diff > 0 && diff <= 1440 ? diff : 0
}

export function taskMinutes(task: Task) {
  return (task.done && task.actual && elapsed(task.actual)) || task.minutes
}

export function isOverdue(task: Task, today: string) {
  return !task.done && !!task.date && task.date < today
}

// Start a trail only when postponing overdue work. Once started, keep it
// continuous across manual changes and trips through the pool.
export function reschedule(task: Task, date: string, today: string): Task {
  if (task.date === date) return task
  const next = { ...task, date }
  if (task.deferredFrom || (isOverdue(task, today) && (!date || date > task.date))) {
    next.deferredFrom = [...(task.deferredFrom ?? []), task.date]
  }
  if (task.repeat) next.repeat = { ...task.repeat, adjusted: true }
  return next
}

// Array order is shared between views. Anchor by task ID so filtering never
// changes which two visible cards the user is dropping between.
export function move(tasks: Task[], id: string, date: string, today: string, before?: string) {
  const task = tasks.find(t => t.id === id)
  if (!task || before === id) return tasks
  const result = tasks.filter(t => t.id !== id)
  const index = result.findIndex(t => t.id === before && t.date === date)
  result.splice(index < 0 ? result.length : index, 0, reschedule(task, date, today))
  return result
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
