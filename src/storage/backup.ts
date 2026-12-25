import { categoryOptions } from '../domain/categories'
import { emojiPattern } from '../domain/goals'
import { expandHistory, validPlanRecords, validPriority } from '../domain/planner'
import { includesSlot } from '../domain/repeats'
import { pruneTrash } from '../domain/trash'
import { cycleNames, tones, type Planner, type Task, type WeeklyRule } from '../domain/model'
import { addDays, elapsed, isTime, weekday } from '../domain/date'
import { limits } from '../domain/limits'

function check(valid: unknown, message: string): asserts valid {
  if (!valid) throw new Error(message)
}

const object = (value: unknown): value is object => value !== null && typeof value === 'object' && !Array.isArray(value)
const text = (value: unknown, max = Infinity) => typeof value === 'string' && value.trim().length > 0 && value.length <= max
const integer = (n: number, min: number, max: number) => Number.isInteger(n) && n >= min && n <= max
const flag = (value: unknown) => value === undefined || typeof value === 'boolean'
const tone = (value: unknown) => typeof value === 'string' && Object.hasOwn(tones, value)
const date = (s: string) => typeof s === 'string' && /^[1-9]\d{3}-\d\d-\d\d$/.test(s) && addDays(s, 0) === s
const monday = (s: string) => date(s) && weekday(s) === 0

function unique(ids: Set<string>, id: string, where: string) {
  check(text(id) && !ids.has(id), where + '的 ID 无效或重复。')
  ids.add(id)
}

// Files come from outside the app. Check the whole snapshot and its references
// before passing anything to the board, including rules outside the visible week.
export function parseBackup(source: string): Planner {
  let raw: unknown
  try {
    raw = JSON.parse(source.replace(/^\uFEFF/, ''))
  } catch {
    throw new Error('JSON 解析失败，请检查文件是否完整。')
  }
  // The first export contained tasks only. The next one added goals.
  if (Array.isArray(raw) && raw.length) raw = { tasks: raw, goals: [] }
  check(object(raw), '无法识别备份，请选择 Strick Mode 导出的 JSON 文件。')
  const fields = ['tasks', 'goals', 'rules', 'skipped', 'customCategories', 'categoryOrder', 'trash']
  check(Object.keys(raw).every(key => fields.includes(key)), '文件包含无法识别的字段，请使用看板导出的备份。')
  const data = raw as Planner
  check(Array.isArray(data.tasks) && Array.isArray(data.goals), '备份需要包含任务和目标列表（tasks、goals）。')
  if (data.rules === undefined && data.skipped === undefined && data.customCategories === undefined && data.categoryOrder === undefined) {
    data.rules = []
    data.skipped = []
  }
  check(Array.isArray(data.rules) && Array.isArray(data.skipped), '重复规则或跳过记录格式错误。')
  check(data.customCategories === undefined || Array.isArray(data.customCategories), '自定义分类列表格式错误。')

  const defaults = categoryOptions({})
  const categories = new Set<string>(defaults.map(c => c.id))
  const labels = new Set(['全部', ...defaults.map(c => c.label)])
  for (const [i, c] of (data.customCategories ?? []).entries()) {
    const where = '第 ' + (i + 1) + ' 个自定义分类'
    check(object(c) && typeof c.id === 'string' && /^custom-\S+$/.test(c.id) && tone(c.tone), where + '的 ID 或颜色无效。')
    unique(categories, c.id, where)
    check(text(c.label, limits.categoryName) && !labels.has(c.label.trim().toLowerCase()), where + '的名称无效或重复。')
    labels.add(c.label.trim().toLowerCase())
  }
  if (data.categoryOrder !== undefined) {
    const order = data.categoryOrder
    check(Array.isArray(order) && new Set(order).size === order.length && order.every(id => categories.has(id)),
      '分类顺序中存在重复或未知的分类。')
  }

  const goals = new Set<string>()
  for (const [i, g] of data.goals.entries()) {
    const where = '第 ' + (i + 1) + ' 个目标'
    check(object(g) && text(g.title, limits.goalTitle) && flag(g.demo), where + '的格式或名称无效。')
    unique(goals, g.id, where)
    check(typeof g.cycle === 'string' && Object.hasOwn(cycleNames, g.cycle) &&
      Number.isFinite(g.target) && g.target > 0, where + '的周期或目标值无效。')
    if (g.manual !== undefined) {
      check(object(g.manual) && g.cycle === 'total' && text(g.manual.unit, limits.goalUnit) &&
        Number.isFinite(g.manual.value) && g.manual.value >= 0, where + '的手动进度无效。')
    } else check(Number.isInteger(g.target), where + '的任务数应为整数。')
    if (g.icon !== undefined) {
      check(object(g.icon) && tone(g.icon.tone) && (g.icon.emoji === undefined ||
        (typeof g.icon.emoji === 'string' && emojiPattern.test(g.icon.emoji))), where + '的图标无效。')
    }
  }

  function template(t: WeeklyRule['template'], where: string) {
    check(object(t) && text(t.title, limits.taskTitle) && typeof t.notes === 'string' && t.notes.length <= limits.notes &&
      integer(t.minutes, 0, limits.plannedMinutes), where + '的标题、备注或预计用时无效。')
    check(t.plannedStart === undefined || isTime(t.plannedStart), where + '的预计开始时间无效。')
    check(validPriority(t.priority), where + '的优先级无效。')
    check(categories.has(t.category), where + '使用了不存在的分类。')
    check(t.goalId === undefined || goals.has(t.goalId), where + '关联的目标不存在。')
  }

  // Editing a series creates non-overlapping revisions sharing the same ID.
  const series = new Map<string, WeeklyRule[]>()
  for (const [i, rule] of data.rules.entries()) {
    const where = '第 ' + (i + 1) + ' 条重复规则'
    check(object(rule) && text(rule.id) && monday(rule.start) &&
      (rule.end === undefined || (monday(rule.end) && rule.end > rule.start)), where + '的 ID 或起止周无效。')
    check(rule.stopOn === undefined || (date(rule.stopOn) && rule.stopOn >= rule.start), where + '的停止重复日期无效。')
    template(rule.template, where)
    check(!('actual' in rule.template), where + '的模板不能包含实际用时。')
    check(!('deferredFrom' in rule.template || 'previousId' in rule.template), where + '的模板不能包含推迟记录。')
    check(!('deferral' in rule.template || 'cancellation' in rule.template), where + '的模板不能包含计划变更。')
    const s = rule.schedule
    check(object(s), where + '缺少重复方式。')
    if ('days' in s) {
      check(!('count' in s) && Array.isArray(s.days) && s.days.length > 0 && s.days.every(d => integer(d, 0, 6)) &&
        new Set(s.days).size === s.days.length, where + '的固定星期无效。')
    } else check(integer(s.count, 1, limits.weeklyCount), where + '的每周次数应为 1 到 ' + limits.weeklyCount + '。')
    const revisions = series.get(rule.id) ?? []
    revisions.push(rule)
    series.set(rule.id, revisions)
  }
  for (const revisions of series.values()) {
    revisions.sort((a, b) => a.start.localeCompare(b.start))
    for (let i = 1; i < revisions.length; i++) {
      const end = revisions[i - 1].end
      check(end && end <= revisions[i].start, '同一重复任务的规则时间段有重叠。')
    }
  }

  function validateTask(t: Task, where: string, deleted = false) {
    template(t, where)
    check(text(t.id), where + '的 ID 无效。')
    check((t.date === '' || date(t.date)) && typeof t.done === 'boolean' && flag(t.demo), where + '的日期或完成状态无效。')
    check(validPlanRecords(t), where + '的推迟或取消记录无效。')
    const trail = 'deferredFrom' in t ? t.deferredFrom : undefined
    if (trail !== undefined) {
      check(!t.cancellation && t.previousId === undefined && Array.isArray(trail) && date(trail[0]) && trail.every((day, i) =>
        (day === '' || date(day)) && day !== (trail[i + 1] ?? t.date)), where + '的推迟记录无效。')
    }
    if (t.actual !== undefined) {
      check(t.done && object(t.actual) && elapsed(t.actual) > 0, where + '的实际时间无效，请检查完成状态和起止时间。')
    }
    if (t.repeat !== undefined) validateOccurrence(t, deleted ? undefined : series, where)
  }

  const ids = new Set<string>()
  for (const [i, t] of data.tasks.entries()) {
    const where = '第 ' + (i + 1) + ' 个任务'
    validateTask(t, where)
    unique(ids, t.id, where)
  }
  // A skipped occurrence may outlive a stopped rule, but cannot also be a task.
  for (const id of data.skipped) {
    unique(ids, id, '跳过记录')
    const match = /^.+:(\d{4}-\d{2}-\d{2}):(\d+)$/.exec(id)
    check(match && monday(match[1]) && integer(Number(match[2]), 0, limits.weeklyCount - 1), '跳过记录中的重复任务编号无效。')
  }
  check(data.trash === undefined || Array.isArray(data.trash), '回收站格式错误。')
  const deletedIds = new Set<string>()
  const now = Date.now()
  for (const [i, item] of (data.trash ?? []).entries()) {
    const where = '回收站第 ' + (i + 1) + ' 个任务'
    check(object(item) && integer(item.index, 0, Number.MAX_SAFE_INTEGER) && integer(item.deletedAt, 0, now),
      where + '的位置或删除时间无效。')
    unique(deletedIds, item.id, where)
    validateTask(item.task, where, true)
    const { task, previousDate } = item
    check(!('deferredFrom' in task) && (task.previousId === undefined ? previousDate === undefined :
      text(task.previousId) && task.previousId !== task.id && previousDate !== undefined &&
      (previousDate === '' || date(previousDate)) && previousDate !== task.date), where + '的推迟记录无效。')
  }
  return pruneTrash({ ...data, tasks: expandHistory(data.tasks) }, now)
}

function validateOccurrence(task: Task, series: Map<string, WeeklyRule[]> | undefined, where: string) {
  const r = task.repeat!
  check(object(r) && text(r.id) && monday(r.week) && flag(r.adjusted) && integer(r.slot, 0, limits.weeklyCount - 1) &&
    task.id === [r.id, r.week, r.slot].join(':'), where + '的重复信息无效。')
  if (!series) return // A deleted occurrence can outlive its rule.
  check(series.get(r.id)?.some(rule => includesSlot(rule, r.week, r.slot)), where + '与重复规则不匹配。')
}
