import { deepEqual, equal, notEqual, ok } from 'node:assert/strict'
import { test } from 'node:test'
import { applySchedule } from '../src/domain/autoSchedule'
import { removeGoal, setGoalLinks } from '../src/domain/goals'
import { parseBackup } from '../src/storage/backup'
import { weekOf } from '../src/domain/date'
import type { Goal } from '../src/domain/model'
import {
  copyDraft, followGoal, repeatDefaults, ruleFromDraft, suggestionFields, switchPattern, validateDraft, weeklySuggestions,
} from '../src/editor/taskDraft'
import { changeTaskPlan, move, restoreCancelled, saveTask, setCompletion } from '../src/domain/planner'
import { project, revise } from '../src/domain/repeats'
import { recover, recycle } from '../src/domain/trash'
import { timelineTime } from '../src/domain/timeline'
import { board, monday, rule, task } from './fixtures'

const week = weekOf(monday)
const actual = { start: '23:45', end: '00:20', nextDay: true }
const repeat = { id: rule.id, week: monday, slot: 0 }
const sample = task('a', { demo: true, repeat, plannedStart: '09:00' })

test('完成、补记和取消完成不改变重复标记，清空实际时间后回到原时段', () => {
  const data = board(sample, task('b'))
  const completed = setCompletion(data, 'a', true)
  equal(completed.tasks[0].demo, true)
  deepEqual(timelineTime(completed.tasks[0]), { start: 540, minutes: 30, isActual: false })
  const recorded = setCompletion(completed, 'a', true, actual)
  deepEqual(timelineTime(recorded.tasks[0]), { start: 1425, minutes: 35, isActual: true })
  equal(recorded.tasks[0].demo, false)
  equal(recorded.tasks[0].repeat, repeat)
  equal(recorded.tasks[1], data.tasks[1])
  const cleared = saveTask(recorded, { ...recorded.tasks[0], actual: undefined }, monday)
  equal(cleared.tasks[0].done, true)
  equal(cleared.tasks[0].repeat?.adjusted, true)
  deepEqual(timelineTime(cleared.tasks[0]), timelineTime(sample))
  const reopened = setCompletion(recorded, 'a', false)
  equal(reopened.tasks[0].actual, undefined)
  equal(reopened.tasks[0].demo, false)
  equal(sample.done, false)
  equal(sample.repeat?.adjusted, undefined)
})

test('主动推迟将草稿改动保留在最新卡，取消和恢复保留推迟链和重复身份', () => {
  const initial = board(sample)
  const edited = { ...sample, title: '复盘', demo: false }
  const next = changeTaskPlan(initial, edited, { kind: 'defer', date: week[1], reason: ' 出差 ' }, monday)
  const [past, current] = next.tasks
  equal(past.title, sample.title)
  equal(past.repeat, undefined)
  equal(current.previousId, past.id)
  equal(current.deferral?.reason, '出差')
  equal(current.title, '复盘')
  equal(current.repeat?.adjusted, true)
  const cancel = { kind: 'cancel' as const, reason: ' 已解决 ' }
  equal(changeTaskPlan(next, past, cancel, monday), next)
  const cancelled = changeTaskPlan(next, current, cancel, monday)
  equal(cancelled.tasks[1].cancellation?.reason, '已解决')
  equal(setCompletion(cancelled, 'a', true), cancelled)
  const restored = restoreCancelled(cancelled, 'a')
  deepEqual(restored.tasks[1], { ...current, cancellation: undefined })
  const back = move(restored.tasks, 'a', monday, monday)
  equal(back.length, 1)
  equal(back[0].previousId, undefined)
  equal(back[0].deferral, undefined)
})

test('复制保留配置，移除历史、完成状态和重复身份，新建时才分配 ID', () => {
  const source = { ...sample, done: true, actual, previousId: 'p', deferral: { at: 1, reason: '推迟' } }
  const draft = copyDraft(source)
  equal(draft.id, '')
  equal(draft.plannedStart, '09:00')
  equal(draft.done, false)
  for (const key of ['repeat', 'actual', 'previousId', 'deferral'] as const) equal(draft[key], undefined)
  const saved = saveTask(board(source), draft, monday)
  equal(saved.tasks[0], source)
  ok(saved.tasks[1].id)
  notEqual(saved.tasks[1].id, source.id)
})

test('排程仅更新列出的实例，未调整的任务和重复模板不变', () => {
  const data = board(sample, task('b', { demo: true }))
  equal(applySchedule(data, new Map()), data)
  const next = applySchedule(data, new Map([['a', '11:00']]))
  equal(next.tasks[0].plannedStart, '11:00')
  equal(next.tasks[0].demo, false)
  equal(next.tasks[0].repeat?.adjusted, true)
  equal(next.tasks[1], data.tasks[1])
  equal(sample.plannedStart, '09:00')
})

test('输入建议按本周最新安排去重，复用时保留已选择的目标和时间块', () => {
  const first = task('a', { title: '  Review ', date: week[1] })
  const last = task('b', { title: 'review', date: week[1], plannedStart: '09:20', goalId: 'old' })
  const data = board(first, last, task('c', { date: '2027-01-04' }), task('d', { date: '' }))
  deepEqual(weeklySuggestions(data, monday), [last])
  const fields = suggestionFields(task('', { goalId: 'g', plannedStart: '15:00', minutes: 15 }), last)
  equal(fields.goalId, 'g')
  equal(fields.minutes, 15)
  equal(fields.plannedStart, '15:00')
})

test('切换重复方式保留手填次数，停止日下限区分新建和修订', () => {
  const initial = task('', { title: '  阅读 ', date: week[4] })
  const goal: Goal = { id: 'g', title: '读书', cycle: 'week', target: 150 }
  const defaults = repeatDefaults(initial, monday, goal)
  equal(defaults.amount, '99')
  equal(defaults.start, monday)
  equal(repeatDefaults(task('b'), monday).start, '2027-01-04')
  const fields = switchPattern({ ...defaults, customCount: true, amount: '2' }, 'days', initial, monday, goal)
  deepEqual(fields.days, [4])
  equal(followGoal(fields, goal).amount, '2')
  const changed = switchPattern(fields, 'count', initial, monday)
  equal(changed.amount, '2')
  const stopped = { ...fields, stopOn: monday }
  equal(validateDraft(initial, initial, stopped, monday).canSave, false)
  equal(validateDraft(initial, initial, stopped, monday, rule).canSave, true)
  equal(validateDraft(initial, initial, { ...fields, days: [] }, monday).canSave, false)
  equal(validateDraft({ ...initial, minutes: 1441 }, initial, fields, monday).canSave, false)
  const saved = ruleFromDraft(initial, stopped, rule)
  equal(saved.template.title, '阅读')
  equal(saved.id, rule.id)
  equal(saved.stopOn, monday)
  deepEqual(saved.schedule, { days: [4] })
})

test('删除的重复实例在规则停止后独立恢复，不复活原规则', () => {
  const data = project({ ...board(), rules: [rule] }, week)
  const deleted = recycle(data, data.tasks[0].id)
  const stopped = revise(deleted, rule, undefined, monday)
  const result = recover(stopped, stopped.trash![0].id)!
  ok(result.detached)
  equal(result.task.repeat, undefined)
  equal(result.data.rules.length, 0)
  deepEqual(result.data.skipped, [data.tasks[0].id])
})

test('另一标签页删除目标后，保存、复制、变更计划和重复草稿均保留输入且备份可导入', () => {
  const goal: Goal = { id: 'g', title: '阅读', target: 1, cycle: 'week' }
  const initial = task('a', { goalId: goal.id })
  const original = { ...board(initial), goals: [goal] }
  const draft = { ...initial, title: '修改后的标题', notes: '未保存的备注' }
  const current = removeGoal(original, goal.id)
  const fields = repeatDefaults(draft, monday, goal, { goalId: goal.id })
  const nextRule = ruleFromDraft(draft, fields)
  const modified = [
    saveTask(current, draft, monday),
    saveTask(current, copyDraft(draft), monday),
    changeTaskPlan(current, draft, { kind: 'defer', date: week[1], reason: '出差' }, monday),
    changeTaskPlan(current, draft, { kind: 'cancel', reason: '下雨' }, monday),
    revise(current, undefined, nextRule, monday),
  ]
  for (const data of modified) {
    const restored = parseBackup(JSON.stringify(data))
    const edited = restored.rules[0]?.template ?? restored.tasks.at(-1)!
    equal(edited.title, draft.title)
    equal(edited.notes, draft.notes)
    equal(edited.goalId, undefined)
  }
  equal(draft.goalId, goal.id)
  equal(nextRule.template.goalId, goal.id)
  equal(saveTask(original, draft, monday).tasks[0].goalId, goal.id)
  equal(revise(original, undefined, nextRule, monday).rules[0].template.goalId, goal.id)
})

test('过期的批量关联选择不能重新关联已删除的目标，也不能覆盖其他目标', () => {
  const current = board(task('a'))
  const selected = new Set(['a'])
  equal(setGoalLinks(current, 'gone', monday, selected), current)
  const first: Goal = { id: 'first', title: '一', target: 1, cycle: 'week' }
  const other = { ...first, id: 'other' }
  const linked = { ...board(task('a', { goalId: other.id })), goals: [first, other] }
  equal(setGoalLinks(linked, first.id, monday, selected).tasks[0].goalId, other.id)
})

test('预计用时只接受 0 至 1440 的整数，普通和重复任务共用错误提示与保存条件', () => {
  const initial = task('a')
  for (const pattern of ['once', 'count'] as const) {
    const fields = { ...repeatDefaults(initial, monday), pattern }
    for (const minutes of [-1, 0, 1.5, 1, 1440, 1441, NaN]) {
      const validation = validateDraft({ ...initial, minutes }, initial, fields, monday)
      const valid = [0, 1, 1440].includes(minutes)
      equal(validation.invalidMinutes, !valid)
      equal(validation.canSave, valid)
    }
  }
})
