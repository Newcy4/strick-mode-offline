import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ChartColumn, Eye, EyeOff, Inbox, Plus, Repeat2, Target, Undo2 } from 'lucide-react'
import { DayCell, DayDetail } from '../board/DayCell'
import { TaskCard, type CardMode } from '../board/TaskCard'
import {
  canSchedule, changeTaskPlan, restoreCancelled, saveTask, setCompletion, type PlanChange,
} from '../domain/planner'
import { categoryActions, goalActions } from './managementActions'
import { useBoardShortcuts } from './useBoardShortcuts'
import { useBoardView } from './useBoardView'
import { BoardSwitch } from '../components/BoardSwitch'
import { SettingsDialog } from '../settings/SettingsDialog'
import { Editor } from '../editor/Editor'
import { PoolList } from '../board/PoolList'
import { DeferPopover, type DeferTarget } from '../tasks/Deferral'
import { GoalPanel } from '../goals/GoalPanel'
import { addGoal } from '../domain/goals'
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
import { usePreference, useTaskOrder } from '../storage/preferences'
import { useTaskMotion } from '../board/useTaskMotion'
import { TimePopover, type TimeTarget } from '../tasks/TaskTime'
import type { ActualTime, Category, Planner, Task, WeeklyRule } from '../domain/model'
import { dateKey, dayNumber, monthNumber, weekdays } from '../domain/date'

type BoardPanel = 'settings' | 'bin' | 'statistics' | { date: string }
type EditorSession = { task: Task; draft?: RepeatDraft }

export function App() {
  const appearance = useTheme()
  const order = useTaskOrder()
  const { finishing, animateCompletion, resetMotion } = useTaskMotion()
  const [manager, setManager] = useState<{ goalId?: string }>()
  const [goalPanel, setGoalPanel] = useState<{ id?: string }>()
  const [today, setToday] = useState(() => dateKey())
  const [cursor, setCursor] = useState(today)
  const { view, setView, canSplit, drawerMode } = useBoardView()
  const split = view === 'split'
  const summary = usePreference<'shown' | 'hidden'>('strick-mode.week-summary', 'shown', v => v === 'shown' || v === 'hidden')
  const showSummary = summary.value === 'shown'
  const [filter, setCategory] = useState<Category | 'all'>('all')
  const [hideDone, setHideDone] = useState(false)
  const [collapsed, setCollapsed] = useState(false)
  const [drawerOpen, setDrawer] = useState(false)
  const drawer = drawerMode && drawerOpen
  // The editor, goals and repeat manager can open over a day detail.
  const [panel, setPanel] = useState<BoardPanel>()
  const detail = typeof panel === 'object' ? panel.date : undefined
  const openDetail = (date: string) => setPanel({ date })
  const closePanel = () => setPanel(undefined)
  const [editor, setEditor] = useState<EditorSession>()
  const editing = editor?.task
  const edit = (task: Task) => setEditor({ task })
  const closeEditor = () => setEditor(undefined)
  const [recording, setRecording] = useState<TimeTarget>()
  const [deferring, setDeferring] = useState<DeferTarget>()
  const [notice, setNotice] = useState<{ text: string; undo: boolean }>()
  const board = useRef<HTMLDivElement>(null)
  const onExternal = useCallback((snapshot: Planner) => {
    resetMotion()
    setDeferring(undefined)
    setNotice(undefined)
    // Keep a draft only when its arrangement still exists at the same step.
    setEditor(session => {
      const current = session?.task
      if (!current?.id) return session
      const latest = snapshot.tasks.find(t => t.id === current.id)
      return latest?.previousId === current.previousId && latest?.date === current.date &&
        latest?.cancellation?.at === current.cancellation?.at ? session : undefined
    })
  }, [resetMotion])
  const planner = usePlanner(onExternal)
  const { stored, storageError, canUndo, prune } = planner
  const { pendingFirst } = order
  const viewData = useMemo(() => boardData(stored, { cursor, view, filter, hideDone, finishing, pendingFirst }),
    [stored, cursor, view, filter, hideDone, finishing, pendingFirst])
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

  function revealDay(date: string, inline: 'nearest' | 'start') {
    const container = board.current
    if (!container || container.scrollWidth <= container.clientWidth) return
    const day = container.querySelector<HTMLElement>('[data-date="' + date + '"]')
    day?.scrollIntoView({ block: 'nearest', inline })
  }
  function navigate(date: string) {
    setCursor(date)
    setDrawer(false)
    // Keep adjacent columns stationary when picking a different day in the visible week.
    if (split && date !== cursor && week.includes(date)) {
      return revealDay(date, 'nearest')
    }
    board.current?.scrollTo(0, 0)
    if (weekly) requestAnimationFrame(() => revealDay(date, 'start'))
  }
  useEffect(() => { if (weekly) navigate(cursor) }, [view])
  useEffect(() => {
    const container = board.current
    if (!weekly || !container) return
    // The number of visible columns can change again after leaving split view.
    // Ignore height changes, including the weekly summary animation.
    let width = container.clientWidth
    const observer = new ResizeObserver(() => {
      if (width === container.clientWidth) return
      width = container.clientWidth
      revealDay(cursor, 'start')
    })
    observer.observe(container)
    return () => observer.disconnect()
  }, [weekly, cursor])
  useEffect(() => { if (!drawerMode) setDrawer(false) }, [drawerMode])
  function commit(next: Planner, text: string) {
    planner.commit(next)
    notify(text)
  }
  function restore(next: Planner) {
    if (!planner.restore(next)) return false
    setCategory('all')
    setHideDone(false)
    resetMotion()
    closePanel()
    setDrawer(false)
    notify('已导入备份，当前看板数据已替换', false)
    return true
  }
  function undo() {
    if (!canUndo) return
    resetMotion()
    planner.undo()
    notify('已撤销', false)
  }
  function newTask(date: string, goalId?: string): Task {
    return { id: '', date, goalId, title: '', notes: '', done: false, minutes: 30, category: category === 'all' ? 'work' : category }
  }
  function add(date: string, goalId?: string) {
    edit(newTask(date, goalId))
  }
  function openRule(draft: RepeatDraft) {
    const goal = goals.find(g => g.id === draft.goalId)
    const example = goal && active.find(t => t.goalId === goal.id)
    const task = {
      ...newTask('', goal?.id), title: goal?.title ?? '',
      ...(example && { category: example.category, minutes: example.minutes }),
      ...draft.previous?.template,
    }
    setEditor({ task, draft })
  }
  function openManager(goalId?: string) {
    if (goalId && !projected.rules.some(r => isOpenRule(r, today) && r.template.goalId === goalId)) openRule({ goalId })
    else setManager({ goalId })
  }
  function saveRule(rule: WeeklyRule, previous?: WeeklyRule) {
    commit(revise(projected, previous, rule, week[0]), previous ? '已修改重复任务' : '已创建重复任务')
    if (rule.start !== week[0]) navigate(rule.start)
    if (category !== 'all' && rule.template.category !== category) setCategory('all')
    closeEditor()
    setManager(undefined)
    setGoalPanel(undefined)
    closePanel()
    if ('days' in rule.schedule) setDrawer(false)
    else if (drawerMode) setDrawer(true)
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
    closeEditor()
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
    closePanel()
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
    closePanel()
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
    closePanel()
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
      if (drawerMode) setDrawer(true)
      requestAnimationFrame(() => document.querySelector('.pool-list')?.scrollTo(0, 0))
    }
  }
  function changeCompletion(task: Task, done: boolean, actual?: ActualTime) {
    const next = setCompletion(projected, task.id, done, actual)
    if (next === projected) return
    if (task.done !== done) {
      const leavesPreview = view === 'month' && pendingFirst && dayTasks(task.date).filter(t => !t.done).length > 3
      animateCompletion(task, {
        detail: !!detail, reorder: pendingFirst && (!!detail || !hideDone), leaving: hideDone || leavesPreview,
      })
    }
    let message = '已完成「' + task.title + '」'
    if (!done) message = task.actual ? '已取消完成并清除实际时间' : '已标记为未完成'
    else if (task.done) message = '已保存实际时间'
    commit(next, message)
  }
  function toggle(task: Task) {
    changeCompletion(task, !task.done)
  }
  function recordTime(target: TimeTarget) {
    if (target.task.actual) edit(target.task)
    else setRecording(target)
  }
  const { drag, start } = useTaskDrag((task, target, gesture) => {
    const result = taskDrop(viewData, task, target, today, gesture)
    if (!result) return
    if (result.kind === 'blocked') return notify('已推迟的任务不能移到今天之前', false)
    if (result.kind === 'create') return edit(result.draft)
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
    disabled: !!(editing || recording || deferring || goalPanel || manager || panel || drag),
    undo, closeDrawer: () => setDrawer(false), add: () => add(drawer ? '' : cursor), today: () => navigate(today),
  })

  const blocked = drag?.target && !canSchedule(drag.task, drag.target.date, today)
  const target = blocked ? undefined : drag?.target
  const showGhost = target?.minute === undefined && (!drag?.gesture || drag.gesture.kind === 'move')
  const ghost = drag && showGhost && <div className={'ghost ' + categoryFor(drag.task.category).tone} data-priority={drag.task.priority}
    ref={drag.ghostRef}>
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
        pendingFirst={pendingFirst} finishing={mode === 'month' && finishing.has(task.id)}
        dragging={drag?.task.id === task.id} edit={edit} defer={setDeferring}
        openGoal={id => setGoalPanel({ id })} record={recordTime}
        {...{ week, today, stops, start, toggle }} />
    </div>
  }

  return <div data-theme={appearance.theme} data-drawer-mode={drawerMode || undefined}
    className={'app' + (collapsed ? ' collapsed' : '') + (drawer ? ' drawer' : '')}>
    {drawer && <button aria-label="关闭侧边栏" className="scrim" onClick={() => setDrawer(false)} />}
    <Sidebar collapseSidebar={() => setCollapsed(true)} closeDrawer={() => setDrawer(false)}
      trashCount={stored.trash?.length ?? 0} openSettings={() => setPanel('settings')}
      openBin={() => {
        prune()
        setPanel('bin')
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
      <Toolbar {...{ view, setView, canSplit, cursor, today, navigate, collapsed }}
        openDrawer={() => setDrawer(true)} expand={() => setCollapsed(false)}
        dragging={!!drag} overShortcut={target?.zone === 'pool-shortcut'} add={() => add(cursor)} />
      {storageError && <p role="alert">{planner.unreadable
        ? '无法读取本地数据，当前改动不会自动保存。请先在看板设置中导出本地原始数据。'
        : '无法保存到浏览器，请先在看板设置中导出任务。'}</p>}
      {weekly && <div className="week-banner" inert={!showSummary}>
        <div>
          <Progress tasks={active} week={week} period={period} cursor={cursor} today={today} goals={goals}
            draggingOverGoal={target?.zone.startsWith('goal:') ?? false}
            openGoals={id => setGoalPanel({ id })} openDay={openDetail} drop={id => zone('goal:' + id, '')} />
        </div>
      </div>}
      <nav className="filters">
        <div className="filter-options">
          <button aria-pressed={category === 'all'} onClick={() => setCategory('all')}>全部</button>
          {categories.map(c => <button key={c.id} className={c.tone} aria-pressed={category === c.id}
            onClick={() => setCategory(c.id)}><i />{c.label}</button>)}
        </div>
        <button className="icon undo" title="撤销 (⌘/Ctrl + Z)" aria-label="撤销" disabled={!canUndo} onClick={undo}><Undo2 /></button>
        {weekly && <BoardSwitch checked={showSummary} toggle={() => summary.choose(showSummary ? 'hidden' : 'shown')}>
          周总结<i aria-hidden="true" />
        </BoardSwitch>}
        <button className="goals-button" aria-label="我的目标" onClick={() => setGoalPanel({})}><Target /><span>我的目标</span></button>
        <button className="stats-button" aria-label="统计" title="统计面板" onClick={() => setPanel('statistics')}><ChartColumn /><span>统计</span></button>
        <button className="visibility" aria-pressed={hideDone} title={hideDone ? '显示已完成' : '隐藏已完成'} onClick={() => setHideDone(!hideDone)}>
          {hideDone ? <EyeOff /> : <Eye />}<span>{hideDone ? '显示已完成' : '隐藏已完成'}</span>
        </button>
      </nav>
      <div className={split ? 'board-panes split' : 'board-panes'}>
        {daily && <DayView date={cursor} today={today} tasks={dayTasks(cursor)} draft={newTask(cursor)}
          schedule={{ active: scheduleTasks, categories, filter: category, apply: schedule }}
          {...{ nextById, categoryFor, toggle, start, drag }} edit={edit} record={recordTime} defer={setDeferring}
          overUntimed={target?.zone === 'untimed'} blocked={!!blocked} />}
        {view !== 'day' && <div className="board-scroll" data-scroll ref={board}>
          <div className={weekly ? 'week-board' : 'month-board'} data-hide-done={hideDone || undefined}>
            {!weekly && weekdays.map(d => <div className="weekday" key={d}>周{d}</div>)}
            {dates.map((date, index) => <DayCell key={date} date={date} outside={!weekly && !isInPeriod(date)} tasks={dayTasks(date)}
              shadeIndex={index < todayColumn ? index : undefined} {...{ cursor, today, weekly, split, add, zone, line, card }}
              open={split ? navigate : openDetail} />)}
          </div>
        </div>}
      </div>
    </main>
    {panel === 'statistics' && <Statistics data={stored} cursor={cursor} today={today} view={view} close={closePanel}
      openDay={date => { navigate(date); openDetail(date) }} />}
    {detail && <DayDetail date={detail} tasks={detailTasks(detail)} {...{ view, add, zone, line, card, ghost }}
      close={closePanel} open={view => { setCursor(detail); setView(view); closePanel() }} />}
    {goalPanel && <GoalPanel tasks={tasks} goals={goals} initialGoalId={goalPanel.id} cursor={cursor} close={() => setGoalPanel(undefined)}
      actions={goalActions(projected, cursor, commit)}
      repeat={openManager} editTask={edit} toggle={toggle} record={recordTime} addTask={goalId => add(cursor, goalId)} />}
    {deferring && <DeferPopover target={deferring} today={today} close={() => setDeferring(undefined)}
      save={change => changePlan(deferring.task, change)} />}
    {recording && <TimePopover target={recording} close={() => setRecording(undefined)} save={actual => {
      changeCompletion(recording.task, true, actual)
      setRecording(undefined)
    }} />}
    {manager && <RepeatManager today={today} rules={projected.rules} goals={goals} monday={week[0]} goalId={manager.goalId}
      edit={openRule} stop={rule => commit(revise(projected, rule, undefined, week[0]), '已停止重复')} close={() => setManager(undefined)} />}
    {editing && <Editor data={stored} cursor={cursor} draft={editor.draft} saveRule={saveRule} stops={stops(byId.get(editing.id) ?? editing)}
      categoryActions={categoryActions(stored, commit)}
      newGoal={goal => commit(addGoal(projected, goal), '目标已创建')} initial={editing} today={today} close={closeEditor} save={save}
      changePlan={changePlan} restorePlan={() => restorePlan(editing)} remove={() => remove(editing)} />}
    {panel === 'bin' && <RecycleBin items={stored.trash ?? []} categoryFor={categoryFor} today={today}
      close={closePanel} restore={restoreDeleted} empty={emptyTrash} />}
    {panel === 'settings' && <SettingsDialog unreadable={planner.unreadable} {...{ appearance, order, stored, today, restore }}
      close={closePanel} clearExamples={hasExamples ? () => {
        commit(withoutExamples(projected), '已清除示例数据')
        closePanel()
        setDrawer(false)
      } : undefined} />}
    {notice && <div className="toast" role="status"><span>{notice.text}</span>{notice.undo && <button onClick={undo}>撤销</button>}</div>}
    {!detail && ghost}
  </div>
}
