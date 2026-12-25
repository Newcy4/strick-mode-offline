import { deepEqual, equal, notEqual, ok } from 'node:assert/strict'
import { test } from 'node:test'
import { parseBackup } from '../src/storage/backup'
import { categoryInUse, categoryOptions, removeCategory, saveCategory } from '../src/domain/categories'
import { weekOf } from '../src/domain/date'
import type { CustomCategory, Goal, Planner } from '../src/domain/model'
import {
  addGoal, advanceGoal, linkableTasks, linkTask, pinGoal, removeGoal, reorderGoals,
  setGoalIcon, setGoalLinks, updateGoal,
} from '../src/domain/goals'
import { activeTasks, move } from '../src/domain/planner'
import { project } from '../src/domain/repeats'
import { report } from '../src/domain/report'
import { recover, recycle } from '../src/domain/trash'
import { board, monday, rule, task } from './fixtures'

const category: CustomCategory = { id: 'custom-review', label: '回顾', tone: 'teal' }
const goal: Goal = { id: 'g', title: '总结', cycle: 'week', target: 3 }
const other: Goal = { ...goal, id: 'other', title: '学习' }
const week = weekOf(monday)
const template = { ...rule.template, category: category.id, goalId: goal.id }
const associated: Planner = {
  ...board(task('a', { ...template }), task('b', { goalId: other.id })),
  customCategories: [category], categoryOrder: [category.id, 'study'],
  rules: [{ ...rule, template }], goals: [goal, other],
}

test('单独存在于任务、模板或回收站的引用均需迁移，缺失、原分类或无效去向不能提交', () => {
  const { tasks, rules } = associated
  const customCategories = [category]
  const empty = { ...board(), customCategories }
  for (const data of [{ ...empty, tasks }, { ...empty, rules }, recycle({ ...empty, tasks }, 'a')]) {
    equal(categoryInUse(data, category.id), true)
    for (const id of [undefined, category.id, 'custom-unknown'] as const) {
      equal(removeCategory(data, category.id, id), data)
    }
    const migrated = removeCategory(data, category.id, 'life')
    equal(categoryInUse(migrated, category.id), false)
    equal(categoryInUse(migrated, 'life'), true)
  }
  equal(removeCategory(empty, category.id).customCategories?.length, 0)
  equal(removeCategory(empty, 'custom-unknown'), empty)
  const created = saveCategory(board(), category)
  deepEqual(saveCategory(created, { ...category, label: '日记' }).customCategories, [{ ...category, label: '日记' }])
  deepEqual(created.customCategories, [category])
})

for (const completed of [false, true]) {
  test('重复实例推迟两次、删除、迁移分类、删除目标、恢复和备份往返 · ' + (completed ? '前序已完成' : '重连'), () => {
    const generated = project(associated, week)
    const id = generated.tasks[2].id
    const once = move(generated.tasks, id, week[1], monday, { deferReason: '首次' })
    const twice = move(once, id, week[2], monday, { deferReason: '再次' })
    const before = recycle({ ...generated, tasks: twice }, id)
    const snapshot = structuredClone(before)
    equal(before.tasks.find(t => t.id === id)?.date, week[1])
    equal(report(before, monday, true).deferrals.count, 1)

    const migrated = removeCategory(before, category.id, 'health')
    const data = removeGoal(migrated, goal.id)
    deepEqual(before, snapshot)
    deepEqual(migrated.goals, [goal, other])
    deepEqual(data.goals, [other])
    deepEqual(data.categoryOrder, categoryOptions(data).map(c => c.id))
    equal(data.categoryOrder?.[0], 'study')
    equal(data.tasks[1], generated.tasks[1])
    for (const item of [...data.tasks.filter(t => t.id !== 'b'), data.trash![0].task, data.rules[0].template]) {
      equal(item.category, 'health')
      equal(item.goalId, undefined)
    }

    const ready = completed ? { ...data, tasks: data.tasks.map(t => t.id === id ? { ...t, done: true } : t) } : data
    const result = recover(ready, ready.trash![0].id)!
    equal(result.detached, completed)
    const restored = result.data
    equal(restored.tasks.filter(t => t.repeat).length, 1)
    equal(activeTasks(restored.tasks).length, completed ? 4 : 3)
    equal(report(restored, monday, true).deferrals.count, completed ? 1 : 2)
    if (completed) {
      notEqual(result.task.id, id)
      equal(result.task.previousId, undefined)
      equal(result.task.deferral, undefined)
      ok(restored.tasks.find(t => t.id === id)?.done)
    } else {
      equal(result.task.id, id)
      equal(result.task.deferral?.reason, '再次')
      equal(restored.tasks.find(t => t.id === result.task.previousId)?.deferral?.reason, '首次')
    }
    const json = JSON.stringify(restored)
    const imported = parseBackup(json)
    deepEqual(imported, JSON.parse(json))
    equal(project(imported, week), imported)
    const next = project(imported, weekOf('2027-01-04')).tasks.at(-1)!
    equal(next.category, 'health')
    equal(next.goalId, undefined)
    deepEqual(before, snapshot)
  })
}

test('目标管理保留顺序和历史，手动增量与图标更新仅取消指定目标的示例标记', () => {
  const manual: Goal = { ...goal, cycle: 'total', demo: true, manual: { value: 1.5, unit: '本' } }
  const initial = addGoal(addGoal(board(), manual), other)
  const pinned = pinGoal(initial, goal.id)
  deepEqual(pinned.goals, [manual, other])
  const advanced = advanceGoal(pinned, goal.id)
  equal(advanced.goals[0].manual?.value, 2.5)
  equal(advanced.goals[0].demo, false)
  const changed = setGoalIcon(pinned, goal.id, { tone: 'fun' })
  equal(changed.goals[0].demo, false)
  equal(changed.goals[0].icon?.tone, 'fun')
  equal(advanceGoal(pinned, other.id), pinned)
  deepEqual(reorderGoals(pinned, [other.id, goal.id]).goals, initial.goals)
  deepEqual(updateGoal(pinned, goal).goals, [goal, other])
  deepEqual(initial.goals, [other, manual])
})

test('关联按所选周过滤重复项，排除历史、取消和其他目标，单次调整不影响模板', () => {
  const data = project({ ...associated, tasks: [
    ...associated.tasks, task('old'), task('new', { previousId: 'old', date: week[1] }),
    task('cancel', { cancellation: { at: 1, reason: '' } }),
  ] }, [...week, '2027-01-04'])
  const available = linkableTasks(data.tasks, goal.id, monday)
  const instance = data.tasks[5]
  deepEqual(available.map(t => t.id), ['a', 'new', instance.id])
  const next = setGoalLinks(data, goal.id, monday, new Set(['new']))
  deepEqual(next.tasks.map(t => t.goalId), [undefined, other.id, undefined, goal.id, undefined, undefined, goal.id])
  equal(next.tasks[5].repeat?.adjusted, true)
  equal(next.tasks[6], data.tasks[6])
  equal(next.rules, data.rules)
  const moved = linkTask(data, instance.id, other.id)
  equal(moved.tasks[5].goalId, other.id)
  equal(moved.tasks[5].repeat?.adjusted, true)
  equal(data.tasks[5].goalId, goal.id)
})
