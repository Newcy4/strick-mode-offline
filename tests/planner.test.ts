import { deepEqual, equal, notEqual, ok, throws } from 'node:assert/strict'
import { test } from 'node:test'
import { parseBackup } from '../src/storage/backup'
import { categoryOptions } from '../src/domain/categories'
import { goalStats } from '../src/domain/goals'
import { withoutExamples } from '../src/domain/examples'
import { activeTasks, expandHistory, move } from '../src/domain/planner'
import { project, revise, stackPool } from '../src/domain/repeats'
import { report } from '../src/domain/report'
import { layout, planAt, range, timelineTime } from '../src/domain/timeline'
import { expiresAt, historyAfterEmpty, pruneTrash, recover, recycle } from '../src/domain/trash'
import type { Planner, WeeklyRule } from '../src/domain/model'
import { addDays, clock, elapsed, minutesOf, monthDay, monthOf, paddedMonthDay, weekOf } from '../src/domain/date'
import { board, monday, rule, task } from './fixtures'

const week = weekOf(monday)
const fixedRule: WeeklyRule = { ...rule, schedule: { days: [0, 3, 4] } }

test('本地日历按周一补齐整周，跨年、闰月和夏令时切换不跳日', () => {
  deepEqual(weekOf('2027-01-03'), [monday, '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03'])
  const month = monthOf('2024-02-29')
  equal(month.length, 35)
  equal(month[0], '2024-01-29')
  equal(month.at(-1), '2024-03-03')
  equal(addDays('2026-03-08', 1), '2026-03-09')
  equal(addDays('2026-11-01', -1), '2026-10-31')
})

test('实际时长仅在显式跨日时跨过午夜，最多 24 小时', () => {
  const actual = { start: '23:40', end: '00:10', nextDay: true }
  equal(elapsed(actual), 30)
  equal(elapsed({ ...actual, nextDay: false }), 0)
  equal(elapsed({ ...actual, end: '23:40' }), 1440)
  equal(elapsed({ ...actual, end: '23:41' }), 0)
  equal(elapsed({ ...actual, start: '24:00' }), 0)
  equal(clock(minutesOf('09:07')), '09:07')
  equal(range(1410, 30), '23:30 – 24:00')
  equal(range(1410, 45), '23:30 – 次日 00:15')
})

test('拖动和拉伸吸附至 15 分钟，重叠结束后恢复单列', () => {
  const a = task('a', { plannedStart: '09:00', done: true })
  deepEqual(planAt(a, 573, { kind: 'move', origin: 550 }), { plannedStart: '09:30', minutes: 30 })
  equal(planAt(a, 586, { kind: 'resize', origin: 570 }).minutes, 45)
  deepEqual(planAt(a, 577, { kind: 'create', origin: 604 }), { plannedStart: '09:30', minutes: 30 })
  deepEqual(timelineTime(a), { start: 540, minutes: 30, isActual: false })
  const events = layout([a, task('b', { plannedStart: '09:15', minutes: 0 }), task('c', { plannedStart: '09:30' })])
  deepEqual(events.map(e => [e.column, e.columns]), [[0, 2], [1, 2], [0, 1]])
})

test('普通移动只改日期，主动推迟和过期改期分别保留旧卡，旧卡不能再移动', () => {
  const original = [task('a'), task('b')]
  const snapshot = structuredClone(original)
  const moved = move(original, 'a', week[1], monday)
  deepEqual(moved.map(t => t.id), ['b', 'a'])
  equal(moved[1].previousId, undefined)
  const once = move(moved, 'a', week[2], monday, { deferReason: ' 等待 ' })
  const twice = move(once, 'a', '', week[3])
  deepEqual(twice.map(t => t.date), [monday, week[1], week[2], ''])
  equal(twice[3].previousId, twice[2].id)
  equal(twice[2].previousId, twice[1].id)
  equal(twice[2].deferral?.reason, '等待')
  equal(move(twice, twice[1].id, week[5], week[3]), twice)
  deepEqual(activeTasks(twice).map(t => t.id), ['b', 'a'])
  deepEqual(original, snapshot)
})

test('旧推迟记录展开为前后相连的卡片，拒绝断链、分叉和环', () => {
  const [a, b, c] = parseBackup(JSON.stringify([{ ...task('c', { date: week[2] }), deferredFrom: week.slice(0, 2) }])).tasks
  equal(c.previousId, b.id)
  equal(b.previousId, a.id)
  throws(() => expandHistory([a, c]), /前序/)
  throws(() => parseBackup(JSON.stringify(board(a, c))), /前序/)
  throws(() => expandHistory([a, b, { ...c, previousId: a.id }]), /多个后续/)
  throws(() => expandHistory([{ ...a, previousId: c.id }, b, c]), /循环/)
})

test('停止日排除当日固定任务，周中停止保留周一发放的任务池批次', () => {
  const stopOn = week[3]
  const rules = [{ ...fixedRule, stopOn }, { ...fixedRule, id: 'pool', schedule: { count: 3 }, stopOn }]
  const source = { ...board(), rules }
  const data = project(source, week)
  deepEqual(data.tasks.map(t => t.date), ['', '', '', monday])
  equal(stackPool(data.tasks)[0].copies.length, 3)
  equal(project(data, week), data)
  equal(project(data, weekOf('2027-01-04')), data)
  equal(source.tasks.length, 0)
})

test('停止重复时已完成和手动调整项保留为独立任务，未改动的实例移除', () => {
  const data = project({ ...board(), rules: [fixedRule] }, week)
  data.tasks[0].done = true
  data.tasks[1].repeat!.adjusted = true
  const stopped = revise(data, fixedRule, undefined, monday)
  deepEqual(stopped.tasks.map(t => t.date), [monday, week[3]])
  ok(stopped.tasks.every(t => !t.repeat))
  equal(data.tasks.length, 3)
})

test('单次删除记录跳过，恢复回到原位，七天到期含边界', () => {
  const data = project({ ...board(), rules: [fixedRule] }, week)
  const id = data.tasks[1].id
  const deleted = recycle(data, id, 100)
  const item = deleted.trash![0]
  deepEqual(deleted.skipped, [id])
  equal(project(deleted, week), deleted)
  equal(expiresAt(item), 100 + 7 * 86400000)
  const restored = recover(deleted, item.id, expiresAt(item) - 1)!
  deepEqual(restored.data.tasks, data.tasks)
  deepEqual(restored.data.skipped, [])
  equal(recover(deleted, item.id, expiresAt(item)), undefined)
  deepEqual(pruneTrash(deleted, expiresAt(item)).trash, [])
  const later = { ...deleted, goals: [{ id: 'g', title: '复盘', target: 1, cycle: 'week' as const }] }
  deepEqual(historyAfterEmpty([data, deleted, later], [item]), [{ ...deleted, trash: [] }, { ...later, trash: [] }])
})

test('回收站恢复推迟尾项会重连，前序已完成时独立恢复', () => {
  const chain = move([task('a')], 'a', week[1], week[1])
  const deleted = recycle(board(...chain), 'a', 100)
  const id = deleted.trash![0].id
  deepEqual(recover(deleted, id, 101)?.data.tasks, [chain[0], { ...chain[1], repeat: undefined }])
  const detached = recover({ ...deleted, tasks: [{ ...deleted.tasks[0], done: true }] }, id, 101)!
  equal(detached.detached, true)
  notEqual(detached.task.id, 'a')
  equal(detached.task.previousId, undefined)
  equal(detached.data.tasks[0].done, true)
})

test('统计按原日期计推迟，按实际用时计完成，排除取消和池中任务', () => {
  const chain = move([task('a')], 'a', week[4], week[4])
  const data = board(...chain, task('b', { done: true, actual: { start: '23:55', end: '00:10', nextDay: true } }),
    task('c', { date: '' }), task('d', { cancellation: { at: 1, reason: '' } }))
  const december = report(data, monday, false)
  equal(december.deferrals.count, 1)
  equal(december.all.total, 1)
  equal(december.comparison.minutes, 15)
  equal(december.comparison.estimate, 30)
  equal(report(data, week[4], false).deferrals.count, 0)
  equal(report(data, monday, true).all.total, 2)
})

test('目标按周月分别计数，手动值独立，清理示例保留已编辑任务的关联', () => {
  const goal = { id: 'g', title: '复盘', cycle: 'week' as const, target: 3, demo: true }
  const data = { ...board(task('a', { goalId: 'g', done: true }), task('b', { goalId: 'g', date: week[4], done: true, demo: true })), goals: [goal] }
  equal(goalStats(goal, data.tasks, monday).value, 2)
  equal(goalStats({ ...goal, cycle: 'month' }, data.tasks, monday).value, 1)
  equal(goalStats({ ...goal, cycle: 'total', manual: { value: 4, unit: '次' } }, data.tasks, monday).value, 4)
  const cleaned = withoutExamples(data)
  deepEqual(cleaned.tasks, [data.tasks[0]])
  deepEqual(cleaned.goals, [{ ...goal, demo: false }])
})

test('备份往返保留分类顺序和规则，拒绝未知引用、重复 ID 和重叠规则', () => {
  const data: Planner = { ...board(task('a')), rules: [fixedRule], categoryOrder: ['study', 'life'] }
  const parse = (patch: Partial<Planner>) => parseBackup(JSON.stringify({ ...data, ...patch }))
  deepEqual(parse({}), data)
  deepEqual(categoryOptions(data).map(c => c.id), ['study', 'life', 'work', 'health', 'fun'])
  throws(() => parse({ tasks: [task('a', { category: 'custom-missing' })] }), /分类/)
  throws(() => parse({ tasks: [task('a', { goalId: 'missing' })] }), /目标/)
  throws(() => parse({ tasks: [task('a'), task('a')] }), /重复/)
  throws(() => parse({ rules: [fixedRule, fixedRule] }), /重叠/)
})

test('备份接受表单上限，超过任意一项就拒绝', () => {
  const max = task('max', { title: '题'.repeat(120), notes: '注'.repeat(2000), minutes: 1440 })
  const data = { ...board(max), rules: [{ ...fixedRule, schedule: { count: 99 } }] }
  deepEqual(parseBackup(JSON.stringify(data)), data)
  for (const patch of [{ title: max.title + '题' }, { notes: max.notes + '注' }, { minutes: 1441 }]) {
    throws(() => parseBackup(JSON.stringify(board({ ...max, ...patch }))), /标题、备注或预计用时/)
  }
  throws(() => parseBackup(JSON.stringify({ ...data, rules: [{ ...fixedRule, schedule: { count: 100 } }] })), /每周次数/)
})

test('移回前序日期合并相邻安排，保留更早的历史和当时的原因', () => {
  const first = move([task('a')], 'a', week[1], monday, { deferReason: '首次' })
  const second = move(first, 'a', week[2], monday, { deferReason: '再次' })
  const back = move(second, 'a', week[1], monday)
  deepEqual(back.map(t => t.date), [monday, week[1]])
  equal(back[1].id, 'a')
  equal(back[1].previousId, back[0].id)
  equal(back[1].deferral?.reason, '首次')
  equal(second[2].deferral?.reason, '再次')
  const original = move(back, 'a', monday, monday)
  equal(original.length, 1)
  equal(original[0].previousId, undefined)
  equal(original[0].deferral, undefined)
})

test('从下周修订仅替换未调整的实例，保留旧周、已完成与已取消安排', () => {
  const nextWeek = weekOf('2027-01-04')
  const projected = project({ ...board(), rules: [fixedRule] }, [...week, ...nextWeek])
  const data = { ...projected, tasks: projected.tasks.map(t => {
    if (t.date === nextWeek[0]) return { ...t, done: true }
    if (t.date === nextWeek[3]) return { ...t, cancellation: { at: 10, reason: '有事' } }
    return t
  }) }
  const updated = { ...fixedRule, template: { ...fixedRule.template, title: '新标题' } }
  const revised = revise(data, fixedRule, updated, nextWeek[0])
  deepEqual(revised.rules.map(r => [r.start, r.end]), [[monday, nextWeek[0]], [nextWeek[0], undefined]])
  deepEqual(revised.tasks, data.tasks.slice(0, -1))
  const result = project(revised, [...week, ...nextWeek])
  deepEqual(result.tasks.slice(0, -1), revised.tasks)
  equal(result.tasks.at(-1)?.title, '新标题')
  equal(result.tasks.at(-1)?.id, data.tasks.at(-1)?.id)
  equal(project(result, nextWeek), result)
  equal(data.tasks.at(-1)?.title, fixedRule.template.title)
})

test('删除推迟尾项后前序已改期，恢复为独立任务，不覆盖新安排', () => {
  const chain = move([task('a')], 'a', week[1], monday, { deferReason: '明天' })
  const deleted = recycle(board(...chain), 'a', 100)
  const changed = { ...deleted, tasks: move(deleted.tasks, 'a', week[3], monday) }
  const restored = recover(changed, changed.trash![0].id, 101)!
  equal(restored.detached, true)
  equal(restored.data.tasks.find(t => t.id === 'a')?.date, week[3])
  equal(restored.task.date, week[1])
  equal(restored.task.previousId, undefined)
  equal(restored.task.deferral, undefined)
  notEqual(restored.task.id, 'a')
})

test('统计展示短日期，任务、目标和排程展示补零日期', () => {
  equal(monthDay('2027-03-05'), '3/5')
  equal(paddedMonthDay('2027-03-05'), '03/05')
})
