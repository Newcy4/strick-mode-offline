import { deepEqual, equal, ok } from 'node:assert/strict'
import { test } from 'node:test'
import { commitSnapshot, emptyBin, importSnapshot, plannerState, pruneSnapshot, undoSnapshot } from '../src/app/plannerState'
import { categoryOptions } from '../src/domain/categories'
import { parseJson, stringList } from '../src/lib/json'
import { applySchedule, defaultRules, scheduleRules, validRules } from '../src/domain/autoSchedule'
import { rawPlanner, readPlanner, writePlanner } from '../src/storage/plannerStorage'
import { recycle } from '../src/domain/trash'
import { board, monday, task } from './fixtures'

const v1 = 'strick-mode.tasks.v1'
const v2 = 'strick-mode.planner.v2'
const v3 = 'strick-mode.planner.v3'
function memory() {
  const values = new Map<string, string>()
  const writes: string[] = []
  return {
    values, writes,
    getItem: (key: string) => values.get(key) ?? null,
    setItem(key: string, value: string) {
      writes.push(key)
      values.set(key, value)
    },
  }
}

test('首次读取初始化示例，v1 展开历史，v2 补默认项，v3 优先且不回写旧键', () => {
  const storage = memory()
  const initial = readPlanner(storage)!
  ok(initial.tasks.length && initial.tasks.every(t => t.demo))
  ok(initial.goals.length)
  const old = JSON.stringify([{ ...task('a', { date: '2026-12-29' }), deferredFrom: [monday] }])
  storage.values.set(v1, old)
  const [previous, latest] = readPlanner(storage)!.tasks
  equal(previous.date, monday)
  equal(latest.previousId, previous.id)
  storage.values.set(v2, JSON.stringify({ tasks: [task('b')], goals: [] }))
  deepEqual(readPlanner(storage), board(task('b')))
  const current = board(task('c'))
  equal(writePlanner(current, 'ifChanged', storage), true)
  equal(writePlanner(current, 'ifChanged', storage), true)
  deepEqual(readPlanner(storage), current)
  equal(writePlanner(current, 'replace', storage), true)
  deepEqual(storage.writes, [v3, v3])
  equal(storage.values.get(v1), old)
})

test('损坏的 v3 不降级覆盖，读取受限时仍可编辑和撤销，只有成功替换才能恢复保存', () => {
  const storage = memory()
  storage.values.set(v2, JSON.stringify(board(task('old'))))
  for (const invalid of ['{', JSON.stringify(board(task('bad', { category: 'custom-missing' })))]) {
    storage.values.set(v3, invalid)
    equal(readPlanner(storage), null)
  }
  const denied = () => { throw Error('storage unavailable') }
  const state = plannerState(readPlanner({ getItem: denied }))
  equal(state.canPersist, false)
  const edited = commitSnapshot(state, recycle(board(task('a')), 'a'))
  equal(edited.canPersist, false)
  equal(undoSnapshot(edited).canPersist, false)
  equal(emptyBin(edited, () => { throw Error('unexpected write') }), edited)
  equal(writePlanner(edited.stored, 'ifChanged', { getItem: denied, setItem: denied }), false)
  const imported = board(task('replacement'))
  equal(importSnapshot(edited, imported, data => writePlanner(data, 'replace', { ...storage, setItem: denied })), edited)
  deepEqual(storage.writes, [])
  const restored = importSnapshot(edited, imported, data => writePlanner(data, 'replace', storage))
  equal(restored.canPersist, true)
  deepEqual(restored.history, [])
  deepEqual(readPlanner(storage), imported)
})

test('第 41 次提交仅淘汰最早快照，外部更新与导入丢弃原历史', () => {
  const first = plannerState(board())
  let state = first
  for (let i = 1; i <= 40; i++) state = commitSnapshot(state, board(task(String(i))))
  equal(state.history.length, 40)
  equal(state.history[0], first.stored)
  state = commitSnapshot(state, board(task('41')))
  equal(state.history.length, 40)
  equal(state.history[0].tasks[0].id, '1')
  const external = plannerState(board(task('external')))
  equal(undoSnapshot(external), external)
  equal(importSnapshot(state, external.stored, () => false), state)
  deepEqual(importSnapshot(state, external.stored, () => true), external)
  for (let i = 0; i < 40; i++) state = undoSnapshot(state)
  equal(state.stored.tasks[0].id, '1')
  equal(undoSnapshot(state), state)
})

test('排程一次撤销全部，空结果和自动清理不新增历史，撤销也清除已过期记录', () => {
  const data = board(task('a'), task('b'))
  const state = plannerState(data)
  equal(commitSnapshot(state, applySchedule(data, new Map())), state)
  const starts = new Map([['a', '09:00'], ['b', '10:00']])
  const scheduled = commitSnapshot(state, applySchedule(data, starts))
  deepEqual(scheduled.stored.tasks.map(t => t.plannedStart), [...starts.values()])
  deepEqual(undoSnapshot(scheduled), state)
  const expired = plannerState(recycle(data, 'a', 0))
  const cleaned = pruneSnapshot(expired)
  deepEqual(cleaned.stored.trash, [])
  equal(cleaned.history, expired.history)
  equal(pruneSnapshot(cleaned), cleaned)
  deepEqual(undoSnapshot(commitSnapshot(expired, data)), cleaned)
})

test('清空回收站先写后生效，失败保留全部状态，成功只允许撤销删除之后的编辑', () => {
  const first = plannerState(board(task('a')))
  const deleted = commitSnapshot(first, recycle(first.stored, 'a'))
  const edited = commitSnapshot(deleted, { ...deleted.stored, tasks: [task('b')] })
  equal(emptyBin(edited, () => false), edited)
  const cleared = emptyBin(edited, snapshot => {
    deepEqual(snapshot.trash, [])
    equal(edited.stored.trash?.length, 1)
    return true
  })
  equal(cleared.history.length, 1)
  const undone = undoSnapshot(cleared)
  deepEqual(undone.stored, { ...board(), trash: [] })
  equal(undoSnapshot(undone), undone)
})

test('偏好损坏或缺失时回退，排程顺序和有效分类从偏好重新计算，不改变原值', () => {
  for (const saved of ['', '{', 'null', '{"priorities":true}', '[1]']) {
    deepEqual(parseJson(saved, [], stringList), [])
    equal(parseJson(saved, defaultRules, validRules), defaultRules)
  }
  deepEqual(parseJson('["work","life"]', [], stringList), ['work', 'life'])
  const saved = { ...defaultRules, workday: [...defaultRules.workday].reverse(), categories: ['custom-gone', 'study'] }
  const rules = scheduleRules(saved, categoryOptions({}))
  deepEqual(rules.workday, defaultRules.workday)
  equal(rules.categories[0], 'study')
  equal(rules.categories.includes('custom-gone'), false)
  equal(saved.workday[0].start, '18:00')
})

test('应急导出保留原始文本，损坏的数据不降级、不改写、不生成示例', () => {
  const storage = memory()
  equal(rawPlanner(storage), null)
  storage.values.set(v1, '[]')
  equal(rawPlanner(storage), '[]')
  storage.values.set(v2, '  {"tasks":[]}  ')
  equal(rawPlanner(storage), '  {"tasks":[]}  ')
  storage.values.set(v3, '{broken')
  equal(readPlanner(storage), null)
  equal(rawPlanner(storage), '{broken')
  deepEqual(storage.writes, [])
})
