import { deepEqual, equal } from 'node:assert/strict'
import { test } from 'node:test'
import { readJsonPreference } from '../src/storage/jsonPreference'
import { defaultRules, scheduleDay, scheduleRules, validRules } from '../src/autoSchedule'
import { layout } from '../src/timeline'
import { categoryOptions } from '../src/categories'
import { activeTasks } from '../src/planner'
import type { Task } from '../src/domain/model'

const date = '2026-12-24' // Thursday
const at = (time: string) => new Date(date + 'T' + time + ':00')
const task = (id: string, patch: Partial<Task> = {}): Task => ({
  id, title: id, date, category: 'work', minutes: 30, done: false, notes: '', ...patch,
})
const examples = [
  task('A', { category: 'study', priority: 'important-urgent', minutes: 60 }),
  task('B', { priority: 'important' }),
  task('C', { category: 'fun', minutes: 60 }),
  task('D', { category: 'health' }),
  task('E', { priority: 'urgent', minutes: 40 }),
]

test('工作日和休息日时段按开始、结束时间升序排列，相同时间保留原分类顺序', () => {
  const slots = [
    { start: '19:00', end: '21:00', categories: ['fun'] },
    { start: '16:00', end: '18:00', categories: ['life'] },
    { start: '09:00', end: '11:30', categories: ['work'] },
    { start: '16:00', end: '17:00', categories: ['work'] },
    { start: '16:00', end: '17:00', categories: ['study'] },
  ]
  const rules = scheduleRules({ ...defaultRules, workday: slots, weekend: slots }, categoryOptions({}))
  const expected = [slots[2], slots[3], slots[4], slots[1], slots[0]]
  deepEqual(rules.workday, expected)
  deepEqual(rules.weekend, expected)
})

test('工作日先比较优先级，再比较分类，剩余时间不足时换段', () => {
  const early = scheduleDay(examples, date, 'all', defaultRules, at('08:30'))
  deepEqual(Object.fromEntries(early.starts), { A: '09:00', E: '10:00', B: '14:00', D: '18:00', C: '18:30' })
  const later = scheduleDay(examples, date, 'all', defaultRules, at('09:50'))
  deepEqual(Object.fromEntries(later.starts), { A: '10:00', E: '14:00', B: '14:40', D: '18:00', C: '18:30' })
  equal(examples[0].plannedStart, undefined)
})

test('首次预留五分钟，之后向上对齐十分钟，放不下才允许超出十分钟', () => {
  const rules = { ...defaultRules, workday: [{ start: '08:00', end: '09:00', categories: ['work'] as Task['category'][] }] }
  const run = (time: string) => scheduleDay([task('a', { minutes: 15 }), task('b', { minutes: 10 })], date, 'all', rules, at(time))
  deepEqual([...run('08:14').starts.values()], ['08:20', '08:40'])
  deepEqual([...run('08:15').starts.values()], ['08:20', '08:40'])
  deepEqual([...run('08:38').starts], [['a', '08:50']])
  const late = (minutes: number, others: Task[] = []) =>
    scheduleDay([task('a', { minutes }), ...others], date, 'all', rules, at('08:38')).starts
  equal(late(20).get('a'), '08:50')
  equal(late(21).size, 0)
  equal(late(15, [task('busy', { plannedStart: '09:00' })]).size, 0)
  equal(run('08:56').starts.size, 0)
  equal(run('23:58').starts.size, 0)
})

test('筛选只影响待排项，避开隐藏和已完成的占用，跳过历史、取消及无时长任务', () => {
  const tasks = [
    task('hidden', { category: 'fun', plannedStart: '09:00', minutes: 25, done: true, actual: { start: '09:00', end: '09:25', nextDay: false } }),
    task('busy', { plannedStart: '09:15', minutes: 18 }),
    task('old'), task('new', { previousId: 'old', date: '2026-12-25' }),
    task('cancel', { cancellation: { at: 1, reason: '' } }),
    task('done', { done: true }), task('missing', { minutes: 0 }), task('study', { category: 'study' }),
    task('a'), task('b'), task('c'),
  ]
  const result = scheduleDay(activeTasks(tasks), date, 'work', defaultRules, at('08:00'))
  deepEqual([...result.starts], [['a', '09:40'], ['b', '10:10'], ['c', '14:00']])
  equal(result.remaining, 1)
})

test('休息日 09:00–21:00 连续开放，新分类自动追加，排序独立可改', () => {
  const saturday = '2026-12-26'
  const categories = categoryOptions({ customCategories: [{ id: 'custom-x', label: '画画', tone: 'gold' }] })
  const rules = scheduleRules(defaultRules, categories)
  deepEqual(rules.categories, ['work', 'study', 'life', 'health', 'fun', 'custom-x'])
  const tasks = [task('paint', { category: 'custom-x' }), task('plan', { minutes: 240 })].map(t => ({ ...t, date: saturday }))
  const run = () => scheduleDay(tasks, saturday, 'all', rules, at('20:30'))
  deepEqual([...run().starts], [['plan', '09:00'], ['paint', '13:00']])
  rules.categories.reverse()
  deepEqual([...run().starts], [['paint', '09:00'], ['plan', '09:30']])
  const changed = { ...defaultRules, priorities: [...defaultRules.priorities].reverse() }
  equal(scheduleDay(examples, date, 'all', changed, at('08:00')).starts.get('B'), '09:00')
})

test('无时段、无可用分类或过去的日期均不排程', () => {
  for (const workday of [[], [{ start: '09:00', end: '11:00', categories: [] }]]) {
    equal(scheduleDay(examples, date, 'all', { ...defaultRules, workday }, at('08:30')).starts.size, 0)
  }
  equal(scheduleDay(examples, date, 'all', defaultRules, new Date('2026-12-25T08:00:00')).starts.size, 0)
})

test('时段重叠或顺序打乱都不重复占用，等优先级保留待定顺序', () => {
  const rules = { ...defaultRules, workday: [
    { start: '10:00', end: '11:00', categories: 'all' as const },
    { start: '09:05', end: '10:30', categories: 'all' as const },
  ] }
  const tasks = [task('first', { minutes: 60 }), task('second'), task('last')]
  const result = scheduleDay(tasks, date, 'all', rules, at('07:00'))
  deepEqual([...result.starts], [['first', '09:10'], ['second', '10:10'], ['last', '10:40']])
})

test('避开昨天跨夜的安排，晚间宽限不跨到第二天', () => {
  const rules = { ...defaultRules, workday: [
    { start: '00:00', end: '01:00', categories: 'all' as const },
    { start: '23:50', end: '23:59', categories: 'all' as const },
  ] }
  const tasks = [task('yesterday', { date: '2026-12-23', plannedStart: '23:50', minutes: 43 }),
    task('a', { minutes: 15 }), task('b', { minutes: 15 }), task('c', { minutes: 10 })]
  const result = scheduleDay(tasks, date, 'all', rules, new Date('2026-12-23T23:59:00'))
  deepEqual([...result.starts], [['a', '00:40'], ['c', '23:50']])
})

const replan = { ...defaultRules, pendingOnly: false }

test('已有设置默认仅处理待定任务，关闭开关后连同上午未完成的任务一起重排', () => {
  const saved = JSON.stringify({ ...defaultRules, pendingOnly: undefined, priorities: ['urgent', 'important-urgent'] })
  equal(validRules(JSON.parse(saved)), true)
  const rules = scheduleRules(readJsonPreference(saved, defaultRules, validRules), categoryOptions({}))
  equal(rules.pendingOnly, true)
  equal(rules.priorities[0], 'urgent')
  const tasks = [
    task('上午', { plannedStart: '09:00', priority: 'urgent' }),
    task('下午', { plannedStart: '14:00' }),
    task('待定', { priority: 'important' }),
  ]
  const run = (settings: typeof defaultRules) => scheduleDay(tasks, date, 'all', settings, at('13:38'))
  deepEqual([...run(rules).starts], [['待定', '14:30']])
  const updated = scheduleRules(replan, categoryOptions({}))
  deepEqual([...run(updated).starts], [['上午', '14:00'], ['待定', '14:30'], ['下午', '15:00']])
  equal(tasks[0].plannedStart, '09:00')
})

test('重排避开已完成、筛选外和无预计用时的任务，不修改开始时间未变的任务', () => {
  const tasks = [
    task('完成', { plannedStart: '10:00', done: true, actual: { start: '14:00', end: '14:30', nextDay: false } }),
    task('其他分类', { plannedStart: '14:30', category: 'study' }),
    task('未估时', { plannedStart: '15:00', minutes: 0 }),
    task('原时间合适', { plannedStart: '15:20' }),
    task('上午', { plannedStart: '10:00' }),
  ]
  const result = scheduleDay(tasks, date, 'work', replan, at('13:00'))
  deepEqual([...result.starts], [['上午', '15:50']])
  equal(result.remaining, 0)
  equal(result.unchanged, 2)
})

test('重排放不下时保留原时间，重新寻找空档，仍放不下的待定任务留在队列', () => {
  const tasks = [
    task('优先', { priority: 'urgent', minutes: 90 }),
    task('原位', { plannedStart: '13:20', minutes: 120 }),
    task('待定溢出', { minutes: 60 }),
    task('上午溢出', { plannedStart: '09:00', minutes: 70 }),
  ]
  const result = scheduleDay(tasks, date, 'all', replan, at('13:00'))
  deepEqual([...result.starts], [['优先', '15:20']])
  equal(result.remaining, 1)
  equal(result.unchanged, 2)
  equal(tasks[1].plannedStart, '13:20')
})

test('保留原位可能引起连续冲突，最终不会挤占任何原位，也不会产生空修改', () => {
  const tasks = [
    task('待定', { priority: 'urgent', minutes: 70 }),
    task('原位1', { plannedStart: '14:00', minutes: 65, category: 'life' }),
    task('原位2', { plannedStart: '15:10', minutes: 65, category: 'life' }),
  ]
  const rules = { ...replan, workday: [defaultRules.workday[1]] }
  const result = scheduleDay(tasks, date, 'all', rules, at('13:00'))
  equal(result.starts.size, 0)
  equal(result.remaining, 1)
  equal(result.unchanged, 2)
  const unchanged = scheduleDay([task('已排', { plannedStart: '14:00' })], date, 'all', rules, at('13:00'))
  equal(unchanged.starts.size, 0)
  equal(unchanged.unchanged, 1)
})

test('已完成任务补记前保留预计时段，补记后改用实际时段', () => {
  const actual = { start: '10:05', end: '10:13', nextDay: false }
  const tasks = [
    task('已完成', { done: true, plannedStart: '09:00', actual }),
    task('无计划', { done: true, actual: { ...actual, start: '10:13', end: '10:30' } }),
    task('无计划无实录', { done: true }),
    task('待补记', { done: true, plannedStart: '09:30' }),
    task('未完成', { plannedStart: '11:00', actual }),
  ]
  deepEqual(layout(tasks).map(e => [e.task.id, e.start, e.minutes, e.columns]), [
    ['待补记', 570, 30, 1], ['已完成', 605, 8, 1], ['无计划', 613, 17, 1], ['未完成', 660, 30, 1],
  ])
  const result = scheduleDay([...tasks, task('a', { minutes: 60 }), task('b')], date, 'all', defaultRules, at('08:00'))
  deepEqual([...result.starts], [['a', '14:00'], ['b', '09:00']])
})

test('实际跨午夜的任务占用次日开头', () => {
  const night = task('跨夜', { done: true, date: '2026-12-23', actual: { start: '23:50', end: '00:23', nextDay: true } })
  equal(layout([night])[0].minutes, 33)
  const rules = { ...defaultRules, workday: [{ start: '00:00', end: '01:00', categories: 'all' as const }] }
  equal(scheduleDay([night, task('a')], date, 'all', rules, new Date('2026-12-23T22:00:00')).starts.get('a'), '00:30')
})
