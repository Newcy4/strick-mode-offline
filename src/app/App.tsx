import { useCallback, useEffect, useRef, useState } from 'react'
import { ChartColumn, Eye, EyeOff, Inbox, Plus, Repeat2, Target, Undo2 } from 'lucide-react'
import { DayCell, DayDetail } from '../board/DayCell'
import { TaskCard, type CardMode } from '../board/TaskCard'
import {
  canSchedule, changeTaskPlan, restoreCancelled, saveTask, setCompletion, type PlanChange, type View,
} from '../domain/planner'
import { categoryInUse, removeCategory, saveCategory } from '../domain/categories'
import { useBoardShortcuts } from './useBoardShortcuts'
import { SettingsDialog } from '../settings/SettingsDialog'
import { Editor } from '../editor/Editor'
import { PoolList } from '../board/PoolList'
import { DeferPopover, type DeferTarget } from '../tasks/Deferral'
import { GoalPanel } from '../goals/GoalPanel'
import {
  addGoal, advanceGoal, pinGoal, removeGoal, reorderGoals, setGoalIcon,
  setGoalLinks, updateGoal,
} from '../domain/goals'
import { MiniCalendar, Progress } from '../board/Calendar'
import { Statistics } from '../board/Statistics'
import type { RepeatDraft } from '../editor/taskDraft'
import { RepeatManager } from '../editor/RepeatTasks'
import { isOpenRule, revise } from '../domain/repeats'
import { RecycleBin } from '../board/RecycleBin'
import { usePlanner } from './usePlanner'
import { withoutExamples } from '../domain/examples'
import { recover, recycle } from '../domain/trash'
import { Sidebar } from '../board/Sidebar'
import { Toolbar } from '../board/Toolbar'
import { DayView } from '../board/DayView'
import { applySchedule, type ScheduleResult } from '../domain/autoSchedule'
import { boardData } from '../board/boardData'
import { taskDrop } from '../board/taskDrop'
import { useTaskDrag } from '../board/useTaskDrag'
import { useTheme } from '../settings/Theme'
import { useTaskOrder } from '../storage/preferences'
import { useTaskMotion } from '../board/useTaskMotion'
import { TimePopover, type TimeTarget } from '../tasks/TaskTime'
import type { ActualTime, Category, Planner, Task, WeeklyRule } from '../domain/model'
import { dateKey, dayNumber, monthNumber, weekdays } from '../domain/date'

export function App() {
  const appearance = useTheme()
  const order = useTaskOrder()
  const captureMotion = useTaskMotion()
  const [manager, setManager] = useState<{ goalId?: string }>()
  const [draft, setDraft] = useState<RepeatDraft>()
  const [goalPanel, setGoalPanel] = useState<{ id?: string }>()
  const [today, setToday] = useState(() => dateKey())
  const [cursor, setCursor] = useState(today)
  const [view, setView] = useState<View>('week')
  const [filter, setCategory] = useState<Category | 'all'>('all')
  const [hideDone, setHideDone] = useState(false)
  const [finishing, setFinishing] = useState<Task[]>([])
  const [collapsed, setCollapsed] = useState(false)
  const [drawer, setDrawer] = useState(false)
  const [settings, setSettings] = useState(false)
  const [binOpen, setBinOpen] = useState(false)
  const [statistics, setStatistics] = useState(false)
  const [detail, setDetail] = useState('')
  const [editing, setEditing] = useState<Task>()
  const [recording, setRecording] = useState<TimeTarget>()
  const [deferring, setDeferring] = useState<DeferTarget>()
  const [notice, setNotice] = useState<{ text: string; undo: boolean }>()
  const board = useRef<HTMLDivElement>(null)
  const onExternal = useCallback((snapshot: Planner) => {
    setDeferring(undefined)
    setNotice(undefined)
    // Keep a draft only when its arrangement still exists at the same step.
    setEditing(current => {
      if (!current?.id) return current
      const latest = snapshot.tasks.find(t => t.id === current.id)
      return latest?.previousId === current.previousId && latest?.date === current.date &&
        latest?.cancellation?.at === current.cancellation?.at ? current : undefined
    })
  }, [])
  const planner = usePlanner(onExternal)
  const { stored, storageError, canUndo, prune } = planner
  const viewData = boardData(stored, { cursor, view, filter, hideDone, finishing, pendingFirst: order.pendingFirst })
  const {
    projected, categories, category, categoryFor, week, dates, weekly, daily, byId, nextById, active,
    pool, scheduleTasks, dayTasks, detailTasks, stops, isInPeriod, hasExamples,
  } = viewData
  const { tasks, goals } = projected
  const todayColumn = weekly ? week.indexOf(today) : -1
  const period = week.includes(today) ? '本周' : '该周'
  const notify = (text: string, undo = true) => setNotice({ text, undo })

  useEffect(() => {
    const tick = setInterval(() => {
      prune()
      const next = dateKey()
      if (next !== today) {
        setCursor(current => current === today ? next : current)
        setToday(next)
      }
    }, 30000)
    return () => clearInterval(tick)
  }, [today, prune])
  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(undefined), 3500)
    return () => clearTimeout(timer)
  }, [notice])

  function navigate(date: string) {
    setCursor(date)
    setDrawer(false)
    board.current?.scrollTo(0, 0)
    requestAnimationFrame(() => {
      const container = board.current
      if (!container || !weekly) return
      const day = container.querySelector<HTMLElement>('[data-date="' + date + '"]')
      if (day && container.scrollWidth > container.clientWidth) {
        container.scrollLeft += day.getBoundingClientRect().left - container.getBoundingClientRect().left
      }
    })
  }
  useEffect(() => { if (weekly) navigate(cursor) }, [view])
  function commit(next: Planner, text: string) {
    planner.commit(next)
    notify(text)
  }
  function restore(next: Planner) {
    if (!planner.restore(next)) return false
    setCategory('all')
    setHideDone(false)
    setFinishing([])
    setSettings(false)
    setDrawer(false)
    notify('已导入备份，当前看板数据已替换', false)
    return true
  }
  function undo() {
    if (!canUndo) return
    planner.undo()
    notify('已撤销', false)
  }
  function newTask(date: string, goalId?: string): Task {
    return { id: '', date, goalId, title: '', notes: '', done: false, minutes: 30, category: category === 'all' ? 'work' : category }
  }
  function add(date: string, goalId?: string) {
    setEditing(newTask(date, goalId))
  }
  function openRule(draft: RepeatDraft) {
    const goal = goals.find(g => g.id === draft.goalId)
    const example = goal && active.find(t => t.goalId === goal.id)
    setDraft(draft)
    setEditing({
      id: '', date: '', done: false, title: goal?.title ?? '', goalId: goal?.id, notes: '',
      category: example?.category ?? (category === 'all' ? 'work' : category),
      minutes: example?.minutes ?? 30, ...draft.previous?.template,
    })
  }
  function openManager(goalId?: string) {
    if (goalId && !projected.rules.some(r => isOpenRule(r, today) && r.template.goalId === goalId)) openRule({ goalId })
    else setManager({ goalId })
  }
  function closeEditor() {
    setEditing(undefined)
    setDraft(undefined)
  }
  function saveRule(rule: WeeklyRule, previous?: WeeklyRule) {
    commit(revise(projected, previous, rule, week[0]), previous ? '已修改重复任务' : '已创建重复任务')
    if (rule.start !== week[0]) navigate(rule.start)
    if (category !== 'all' && rule.template.category !== category) setCategory('all')
    closeEditor()
    setManager(undefined)
    setGoalPanel(undefined)
    setDetail('')
    if ('days' in rule.schedule) setDrawer(false)
    else if (window.matchMedia('(max-width: 1120px)').matches) setDrawer(true)
    else setCollapsed(false)
    if ('count' in rule.schedule) {
      requestAnimationFrame(() => document.querySelector('.pool-list')?.scrollTo(0, 0))
    }
  }
  function save(task: Task) {
    commit(saveTask(projected, task, today), !task.date ? '已放入任务池' : task.id ? '任务已更新' : '任务已创建')
    if (task.date && !isInPeriod(task.date)) navigate(task.date)
    if (task.date && category !== 'all' && task.category !== category) setCategory('all')
    if (task.date) setDrawer(false)
    setEditing(undefined)
  }
  function schedule({ starts, message }: ScheduleResult) {
    const next = applySchedule(projected, starts)
    if (next === projected) return notify(message, false)
    commit(next, message)
  }
  function remove(task: Task) {
    const previous = task.previousId && byId.get(task.previousId)
    const next = recycle(projected, task.id)
    closeEditor()
    if (next === projected) return
    if (!previous) {
      commit(next, task.repeat ? '本次任务已移入回收站' : '任务已移入回收站')
      return
    }
    const date = previous.date
    commit(next, '已移入回收站，' + (date ? '已恢复 ' + monthNumber(date) + '月' + dayNumber(date) + '日的安排' : '已恢复到任务池'))
    setDetail('')
    setGoalPanel(undefined)
    if (category !== 'all' && previous.category !== category) setCategory('all')
    if (previous.done) setHideDone(false)
    if (date) setDrawer(false)
    showDestination(date)
  }
  function emptyTrash() {
    if (!planner.emptyTrash()) return false
    setNotice(undefined)
    return true
  }
  function restoreDeleted(id: string) {
    const result = recover(projected, id)
    setBinOpen(false)
    if (!result) {
      prune()
      notify('这项任务已过期或已恢复', false)
      return
    }
    const { task, detached } = result
    commit(result.data, detached ? '原安排已变更，已恢复为独立任务' : task.date ? '已恢复到原日期' : '已恢复到任务池')
    if (task.done) setHideDone(false)
    if (category !== 'all' && category !== task.category) setCategory('all')
    if (task.date) setDrawer(false)
    else if (task.repeat && !task.previousId && task.repeat.week !== week[0]) navigate(task.repeat.week)
    showDestination(task.date)
  }
  function changePlan(task: Task, change: PlanChange) {
    if (task.done || task.cancellation || nextById.has(task.id)) return
    closeEditor()
    setDeferring(undefined)
    setGoalPanel(undefined)
    if (category !== 'all' && task.category !== category) setCategory('all')
    const before = change.kind === 'defer' ? viewData.firstAt(change.date) : undefined
    const next = changeTaskPlan(projected, task, change, today, before)
    if (next === projected) return
    if (change.kind === 'cancel') return commit(next, '任务已取消，可在卡片中恢复')
    const { date } = change
    commit(next, date ? '已推迟到 ' + monthNumber(date) + '月' + dayNumber(date) + '日' : '已收回到任务池')
    setDetail('')
    if (date) setDrawer(false)
    showDestination(date)
  }
  function restorePlan(task: Task) {
    closeEditor()
    commit(restoreCancelled(projected, task.id), '已删除取消记录，任务已恢复')
  }
  function showDestination(date: string) {
    if (date) {
      if (!isInPeriod(date) || (weekly && board.current && board.current.scrollWidth > board.current.clientWidth)) navigate(date)
    } else {
      setCollapsed(false)
      if (window.matchMedia('(max-width: 1120px)').matches) setDrawer(true)
      requestAnimationFrame(() => document.querySelector('.pool-list')?.scrollTo(0, 0))
    }
  }
  function changeCompletion(task: Task, done: boolean, actual?: ActualTime) {
    const next = setCompletion(projected, task.id, done, actual)
    if (next === projected) return
    if (task.done !== done) animateCompletion(task)
    let message = '已完成「' + task.title + '」'
    if (!done) message = task.actual ? '已取消完成并清除实际时间' : '已标记为未完成'
    else if (task.done) message = '已保存实际时间'
    commit(next, message)
  }
  function toggle(task: Task) {
    changeCompletion(task, !task.done)
  }
  function recordTime(target: TimeTarget) {
    if (target.task.actual) setEditing(target.task)
    else setRecording(target)
  }
  function animateCompletion(task: Task) {
    const animate = !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const leavesPreview = view === 'month' && order.pendingFirst && dayTasks(task.date).filter(t => !t.done).length > 3
    if (animate && order.pendingFirst && (detail || !hideDone)) captureMotion(task, !!detail)
    // Persist immediately, but keep each disappearing card mounted for its check.
    if (animate && !task.done && (hideDone || leavesPreview)) {
      setFinishing(items => [...items, task])
      setTimeout(() => setFinishing(items => items.filter(item => item !== task)), 420)
    }
  }
  const { drag, start } = useTaskDrag((task, target, gesture) => {
    const result = taskDrop(viewData, task, target, today, gesture)
    if (!result) return
    if (result.kind === 'blocked') return notify('已推迟的任务不能移到今天之前', false)
    if (result.kind === 'create') return setEditing(result.draft)
    if (result.kind === 'goal') {
      commit(result.next, '已关联「' + result.title + '」')
      setDrawer(false)
      return
    }
    const { date } = target
    if (result.kind === 'time') {
      commit(result.next, result.start ? '预计 ' + result.start + ' 开始' : '已设为待定时间')
    } else {
      commit(result.next, task.date === date ? '已调整顺序' : date ? '已安排到 ' + monthNumber(date) + '月' + dayNumber(date) + '日' : '已移回任务池')
      if (date && !isInPeriod(date)) navigate(date)
    }
    setDrawer(false)
    if (result.kind === 'time' || date) {
      if (category !== 'all' && task.category !== category) setCategory('all')
      if (task.done) setHideDone(false)
    }
  })

  useBoardShortcuts({
    disabled: !!(editing || recording || deferring || goalPanel || manager || settings || binOpen || statistics || detail || drag),
    undo, closeDrawer: () => setDrawer(false), add: () => add(drawer ? '' : cursor), today: () => navigate(today),
  })

  const blocked = drag?.target && !canSchedule(drag.task, drag.target.date, today)
  const target = blocked ? undefined : drag?.target
  const showGhost = target?.minute === undefined && (!drag?.gesture || drag.gesture.kind === 'move')
  const ghost = drag && showGhost && <div className={'ghost ' + categoryFor(drag.task.category).tone} data-priority={drag.task.priority}
    style={{ left: drag.x, top: drag.y }}>
    {drag.task.title}
    {blocked && <small>不能移到今天之前</small>}
  </div>
  function zone(name: string, date: string) {
    return { 'data-zone': name, 'data-date': date, 'data-over': target?.zone === name || undefined }
  }
  function line(name: string, before?: string) {
    return target?.zone === name && target.before === before ? <div className="insert" /> : null
  }
  function card(task: Task, mode: CardMode, copies = 1) {
    return <div className="slot" key={task.id}>
      {line(mode + task.date, task.id)}
      <TaskCard task={task} mode={mode} copies={copies} category={categoryFor(task.category)}
        next={nextById.get(task.id)} goal={goals.find(g => g.id === task.goalId)}
        pendingFirst={order.pendingFirst} finishing={mode === 'month' && finishing.some(item => item.id === task.id)}
        dragging={drag?.task.id === task.id} edit={setEditing} defer={setDeferring}
        openGoal={id => setGoalPanel({ id })} record={recordTime}
        {...{ week, today, stops, start, toggle }} />
    </div>
  }

  return <div data-theme={appearance.theme} className={'app' + (collapsed ? ' collapsed' : '') + (drawer ? ' drawer' : '')}>
    {drawer && <button aria-label="关闭侧边栏" className="scrim" onClick={() => setDrawer(false)} />}
    <Sidebar collapseSidebar={() => setCollapsed(true)} closeDrawer={() => setDrawer(false)}
      trashCount={stored.trash?.length ?? 0} openSettings={() => setSettings(true)}
      openBin={() => {
        prune()
        setBinOpen(true)
      }}>
      <MiniCalendar {...{ today, cursor, view, navigate, zone: target?.zone }} />
      <section className="pool-section" {...zone('pool', '')}>
        <header><Inbox /><h2>任务池</h2><span className="count">{pool.length}</span>
          <button className="icon repeat-entry" title="重复任务" aria-label="管理重复任务" onClick={() => openManager()}><Repeat2 /></button>
          <button className="icon" aria-label="添加到任务池" onClick={() => add('')}><Plus /></button>
        </header>
        <PoolList pool={pool} categories={categories} line={before => line('pool', before)}
          renderCard={({ task, copies }) => card(task, 'pool', copies.length)} />
      </section>
    </Sidebar>

    <main>
      <Toolbar {...{ view, setView, cursor, today, navigate, collapsed }}
        openDrawer={() => setDrawer(true)} expand={() => setCollapsed(false)}
        dragging={!!drag} overShortcut={target?.zone === 'pool-shortcut'} add={() => add(cursor)} />
      {storageError && <p role="alert">无法保存到浏览器，请先在看板设置中导出任务。</p>}
      {weekly && <Progress tasks={active} week={week} period={period} cursor={cursor} today={today} goals={goals}
        draggingOverGoal={target?.zone.startsWith('goal:') ?? false}
        openGoals={id => setGoalPanel({ id })} openDay={setDetail} drop={id => zone('goal:' + id, '')} />}
      <nav className="filters">
        <div className="filter-options">
          <button aria-pressed={category === 'all'} onClick={() => setCategory('all')}>全部</button>
          {categories.map(c => <button key={c.id} className={c.tone} aria-pressed={category === c.id}
            onClick={() => setCategory(c.id)}><i />{c.label}</button>)}
        </div>
        <button className="icon undo" title="撤销 (⌘/Ctrl + Z)" aria-label="撤销" disabled={!canUndo} onClick={undo}><Undo2 /></button>
        <button className="goals-button" aria-label="我的目标" onClick={() => setGoalPanel({})}><Target /><span>我的目标</span></button>
        <button className="stats-button" aria-label="统计" title="统计面板" onClick={() => setStatistics(true)}><ChartColumn /><span>统计</span></button>
        <button className="visibility" aria-pressed={hideDone} title={hideDone ? '显示已完成' : '隐藏已完成'} onClick={() => setHideDone(!hideDone)}>
          {hideDone ? <EyeOff /> : <Eye />}<span>{hideDone ? '显示已完成' : '隐藏已完成'}</span>
        </button>
      </nav>
      {daily ? <DayView date={cursor} today={today} tasks={dayTasks(cursor)} draft={newTask(cursor)}
        schedule={{ active: scheduleTasks, categories, filter: category, apply: schedule }}
        {...{ nextById, categoryFor, toggle, start, drag }} edit={setEditing} record={recordTime} defer={setDeferring}
        overUntimed={target?.zone === 'untimed'} blocked={!!blocked} /> :
        <div className="board-scroll" data-scroll ref={board}>
          <div className={weekly ? 'week-board' : 'month-board'} data-hide-done={hideDone || undefined}>
            {!weekly && weekdays.map(d => <div className="weekday" key={d}>周{d}</div>)}
            {dates.map((date, index) => <DayCell key={date} date={date} outside={!weekly && !isInPeriod(date)} tasks={dayTasks(date)}
              shadeIndex={index < todayColumn ? index : undefined} {...{ cursor, today, weekly, add, zone, line, card }} open={setDetail} />)}
          </div>
        </div>}
    </main>
    {statistics && <Statistics data={stored} cursor={cursor} today={today} view={view} close={() => setStatistics(false)}
      openDay={date => { setStatistics(false); navigate(date); setDetail(date) }} />}
    {detail && <DayDetail date={detail} tasks={detailTasks(detail)} {...{ view, add, zone, line, card, ghost }}
      close={() => setDetail('')} open={view => { setCursor(detail); setView(view); setDetail('') }} />}
    {goalPanel && <GoalPanel tasks={tasks} goals={goals} initialGoalId={goalPanel.id} cursor={cursor} close={() => setGoalPanel(undefined)}
      actions={{
        save: (goal, creating) => creating
          ? commit(addGoal(projected, goal), '已新建并置顶目标')
          : commit(updateGoal(projected, goal), '已更新目标'),
        remove: id => {
          const next = removeGoal(projected, id)
          commit(next, '目标已删除，任务已保留')
          return next.goals[0]?.id ?? ''
        },
        icon: (id, icon) => commit(setGoalIcon(projected, id, icon), '已更新目标图标'),
        advance: id => commit(advanceGoal(projected, id), '已更新目标'),
        pin: id => commit(pinGoal(projected, id), '已置顶目标'),
        reorder: ids => commit(reorderGoals(projected, ids), '已调整目标顺序'),
        link: (id, selected) => commit(setGoalLinks(projected, id, cursor, selected), '已更新关联任务'),
      }}
      repeat={openManager} editTask={setEditing} toggle={toggle} record={recordTime} addTask={goalId => add(cursor, goalId)} />}
    {deferring && <DeferPopover target={deferring} today={today} close={() => setDeferring(undefined)}
      save={change => changePlan(deferring.task, change)} />}
    {recording && <TimePopover target={recording} close={() => setRecording(undefined)} save={actual => {
      changeCompletion(recording.task, true, actual)
      setRecording(undefined)
    }} />}
    {manager && <RepeatManager today={today} rules={projected.rules} goals={goals} monday={week[0]} goalId={manager.goalId}
      edit={openRule} stop={rule => commit(revise(projected, rule, undefined, week[0]), '已停止重复')} close={() => setManager(undefined)} />}
    {editing && <Editor data={stored} cursor={cursor} draft={draft} saveRule={saveRule} stops={stops(byId.get(editing.id) ?? editing)}
      categoryActions={{
        inUse: id => categoryInUse(stored, id),
        reorder: categoryOrder => commit({ ...stored, categoryOrder }, '已更新分类'),
        save: item => commit(saveCategory(stored, item), '已更新分类'),
        remove: (id, destination) => {
          const next = removeCategory(stored, id, destination)
          if (next === stored) return false
          commit(next, '已更新分类')
          return true
        },
      }}
      newGoal={goal => commit(addGoal(projected, goal), '目标已创建')} initial={editing} today={today} close={closeEditor} save={save}
      changePlan={changePlan} restorePlan={() => restorePlan(editing)} remove={() => remove(editing)} />}
    {binOpen && <RecycleBin items={stored.trash ?? []} categoryFor={categoryFor} today={today}
      close={() => setBinOpen(false)} restore={restoreDeleted} empty={emptyTrash} />}
    {settings && <SettingsDialog {...{ appearance, order, stored, today, restore }}
      close={() => setSettings(false)} clearExamples={hasExamples ? () => {
        commit(withoutExamples(projected), '已清除示例数据')
        setSettings(false)
        setDrawer(false)
      } : undefined} />}
    {notice && <div className="toast" role="status"><span>{notice.text}</span>{notice.undo && <button onClick={undo}>撤销</button>}</div>}
    {!detail && ghost}
  </div>
}
