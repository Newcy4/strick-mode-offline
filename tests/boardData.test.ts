import { deepEqual, equal, ok } from 'node:assert/strict'
import { test } from 'node:test'
import { boardData } from '../src/board/boardData'
import { taskDrop } from '../src/board/taskDrop'
import { applySchedule, defaultRules, scheduleDay } from '../src/domain/autoSchedule'
import type { Planner, Task, WeeklyRule } from '../src/domain/model'
import { board, monday, rule, task } from './fixtures'

const view = (data: Planner, patch: Partial<Parameters<typeof boardData>[1]> = {}) => boardData(data, {
  cursor: monday, view: 'week', filter: 'all', hideDone: false, finishing: new Set(), pendingFirst: true, ...patch,
})
const ids = (tasks: Task[]) => tasks.map(t => t.id)

test('浏览周、月、日仅投影对应整周，不改变快照，周一跨夜占用不进入排程结果', () => {
  const sunday: WeeklyRule = {
    ...rule, start: '2026-12-21', schedule: { days: [6] },
    template: { ...rule.template, plannedStart: '23:50', minutes: 40, category: 'study' },
  }
  const data = { ...board(task('a')), rules: [sunday] }
  const original = structuredClone(data)
  const week = view(data)
  deepEqual(week.projected.tasks.map(t => t.date), [monday, '2027-01-03'])
  equal(week.scheduleTasks, week.active)
  const month = view(data, { view: 'month' })
  deepEqual(month.projected.tasks.map(t => t.date), [monday, '2026-12-27', '2027-01-03'])
  equal(month.isInPeriod('2027-01-03'), false)
  const day = view(data, { view: 'day', filter: 'work' })
  deepEqual(day.projected, week.projected)
  deepEqual(day.dayTasks(monday), data.tasks)
  const split = view(data, { view: 'split', filter: 'work' })
  equal(split.weekly && split.daily, true)
  equal(split.isInPeriod('2027-01-03'), true)
  equal(split.isInPeriod('2027-01-04'), false)
  deepEqual(split.projected, week.projected)
  deepEqual(split.scheduleTasks, day.scheduleTasks)
  const result = scheduleDay(day.scheduleTasks, monday, day.category, {
    ...defaultRules, workday: [{ start: '00:00', end: '02:00', categories: 'all' }],
  }, new Date('2026-12-27T12:00:00'))
  deepEqual([...result.starts], [['a', '00:30']])
  const next = applySchedule(day.projected, result.starts)
  equal(next.tasks[0].plannedStart, '00:30')
  deepEqual(ids(next.tasks), ids(week.projected.tasks))
  deepEqual(data, original)
})

test('日周双屏共用任务和筛选，周卡拖入时间轴可以改期，已完成任务不能拖改时段', () => {
  const tomorrow = '2026-12-29'
  const a = task('a', { date: tomorrow })
  const done = task('done', { done: true, plannedStart: '10:00' })
  const options = { view: 'split', filter: 'work' } as const
  const current = view(board(a, done, task('other', { category: 'life' })), options)
  const target = { zone: 'timeline', date: monday, minute: 540 }
  equal(taskDrop(current, done, target, monday), undefined)
  equal(taskDrop(current, done, { zone: 'untimed', date: monday }, monday), undefined)
  const result = taskDrop(current, a, target, monday)
  ok(result?.kind === 'time')
  const next = view(result.next, options)
  deepEqual(ids(next.dayTasks(monday)), ['a', 'done'])
  deepEqual(next.dayTasks(tomorrow), [])
  equal(next.dayTasks(monday)[0].plannedStart, '09:00')
  equal(next.active.length, 3)
})

test('主看板保留历史与取消卡，筛选、隐藏和完成动画不影响详情、活动任务或任务池', () => {
  const done = task('done', { done: true })
  const latest = task('latest', { date: '2026-12-29', previousId: 'old' })
  const data = board(done, task('other', { category: 'study' }), task('old'), latest,
    task('cancel', { cancellation: { at: 1, reason: '' } }), task('pool', { date: '', category: 'study' }))
  const current = view(data, { filter: 'work', hideDone: true, finishing: new Set([done.id]) })
  deepEqual(ids(current.dayTasks(monday)), ['done', 'old', 'cancel'])
  deepEqual(ids(current.detailTasks(monday)), ['other', 'old', 'cancel', 'done'])
  deepEqual(ids(current.active), ['done', 'other', 'latest', 'pool'])
  deepEqual(ids(current.stops(latest)), ['old', 'latest'])
  equal(current.nextById.get('old'), latest)
  equal(current.firstAt(''), 'pool')
  const filtered = view(data, { filter: 'work', hideDone: true })
  deepEqual(ids(filtered.dayTasks(monday)), ['old', 'cancel'])
  equal(filtered.firstAt(monday), 'done')
  equal(view(data, { filter: 'custom-deleted' }).category, 'all')
  deepEqual(ids(view(data, { pendingFirst: false }).dayTasks(monday)), ['done', 'other', 'old', 'cancel'])
})

test('同日拖到已完成分组前视为待办末尾，视觉顺序没变不新增提交', () => {
  const a = task('a'), b = task('b'), done = task('done', { done: true })
  const data = board(done, a, b)
  const target = { zone: 'week' + monday, date: monday, before: 'done' }
  equal(taskDrop(view(data), b, target, monday), undefined)
  const next = taskDrop(view(data), a, target, monday)
  ok(next?.kind === 'move')
  deepEqual(ids(view(next.next).dayTasks(monday)), ['b', 'a', 'done'])
  const manual = taskDrop(view(data, { pendingFirst: false }), b, target, monday)
  ok(manual?.kind === 'move')
  deepEqual(ids(manual.next.tasks), ['b', 'done', 'a'])
  deepEqual(ids(data.tasks), ['done', 'a', 'b'])
})

test('任务池内移动整叠，排到下周只取一个并保留原重复周，拖到目标只改变一个实例', () => {
  const data: Planner = {
    ...board(task('tail', { date: '' })), rules: [{ ...rule, schedule: { count: 3 } }],
    goals: [{ id: 'g', cycle: 'week', target: 2, title: '读取' }],
  }
  const current = view(data)
  const stack = current.pool[0]
  equal(stack.copies.length, 3)
  const moved = taskDrop(current, stack.task, { zone: 'pool', date: '' }, monday)
  ok(moved?.kind === 'move')
  deepEqual(ids(moved.next.tasks), ['tail', ...ids(stack.copies)])
  const future = '2027-01-04'
  const placed = taskDrop(current, stack.task, { zone: 'mini', date: future }, monday)
  ok(placed?.kind === 'move')
  equal(view(placed.next).pool[0].copies.length, 2)
  const [copy] = view(placed.next, { cursor: future }).dayTasks(future)
  deepEqual(copy.repeat, { ...stack.task.repeat, adjusted: true })
  const linked = taskDrop(current, stack.task, { zone: 'goal:g', date: '' }, monday)
  ok(linked?.kind === 'goal')
  deepEqual(ids(linked.next.tasks.filter(t => t.goalId)), [stack.task.id])
  equal(linked.next.tasks[0].repeat?.adjusted, true)
  equal(data.tasks.length, 1)
})

test('时间轴框选只打开草稿，移动、拉伸、退回待定分别保存，禁止推迟链倒移到过去', () => {
  const a = task('a', { plannedStart: '09:00', demo: true })
  const b = task('b', { previousId: 'old' })
  const current = view(board(a, task('old', { date: '2026-12-25' }), b), { view: 'day' })
  const target = { zone: 'timeline', date: monday, minute: 584 }
  const draft = taskDrop(current, task(''), target, monday, { kind: 'create', origin: 540 })
  ok(draft?.kind === 'create')
  equal(draft.draft.minutes, 45)
  const moved = taskDrop(current, a, target, monday, { kind: 'move', origin: 555 })
  ok(moved?.kind === 'time')
  equal(moved.start, '09:30')
  equal(moved.next.tasks[0].demo, false)
  const resized = taskDrop(current, a, target, monday, { kind: 'resize', origin: 570 })
  ok(resized?.kind === 'time')
  equal(resized.next.tasks[0].minutes, 45)
  const pending = taskDrop(current, a, { zone: 'untimed', date: monday }, monday)
  ok(pending?.kind === 'time')
  equal(pending.next.tasks[0].plannedStart, undefined)
  equal(taskDrop(current, a, { ...target, minute: 540 }, monday), undefined)
  equal(taskDrop(current, b, { ...target, date: '2026-12-27' }, monday)?.kind, 'blocked')
  equal(a.plannedStart, '09:00')
})

test('拖动期间切换快照只改最新任务的时段，外部改期或删除则放弃落点', () => {
  const source = task('a', { goalId: 'removed' })
  const latest = task('a', { title: '外部修改' })
  const target = { zone: 'timeline', date: monday, minute: 540 }
  const next = taskDrop(view(board(latest)), source, target, monday)
  ok(next?.kind === 'time')
  equal(next.next.tasks[0].goalId, undefined)
  equal(next.next.tasks[0].title, latest.title)
  equal(next.next.tasks[0].plannedStart, '09:00')
  equal(taskDrop(view(board()), source, target, monday), undefined)
  equal(taskDrop(view(board({ ...latest, date: '2026-12-29' })), source, target, monday), undefined)
})

test('完成退场按 ID 维持原位，结束后恢复待办优先，详情始终按实际状态排序', () => {
  const data = board(task('a', { done: true }), task('b'), task('c', { done: true }))
  const current = view(data, { finishing: new Set(['a']) })
  deepEqual(ids(current.dayTasks(monday)), ['a', 'b', 'c'])
  deepEqual(ids(current.detailTasks(monday)), ['b', 'a', 'c'])
  deepEqual(ids(view(data).dayTasks(monday)), ['b', 'a', 'c'])
  deepEqual(ids(data.tasks), ['a', 'b', 'c'])
})
