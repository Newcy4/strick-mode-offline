import { BoardSwitch } from './components/BoardSwitch'
import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowUpRight, BookOpen, BriefcaseBusiness, CalendarDays, CalendarRange, ChartColumn, ChevronLeft, ChevronRight,
  Coffee, Columns3, Dumbbell, Eye, EyeOff, Gamepad2, GripVertical, Inbox, LockKeyhole, Menu,
  PanelLeftClose, PanelLeftOpen, Plus, Repeat2, Settings2, Tag, Target, Trash2, Undo2, X,
} from 'lucide-react'
import { GoalSymbol } from './GoalIcon'
import { NotePreview } from './NotePreview'
import { activeTasks, latestTasks, canSchedule, isOverdue, type PlanChange, move, priorCards, successors, type View } from './planner'
import { categoryOptions, findCategory } from './categories'
import { BackupImport } from './BackupImport'
import { Editor } from './Editor'
import { PoolList } from './PoolList'
import { prioritySurface } from './Priority'
import { Dialog } from './Dialog'
import { DeferButton, DeferPopover, DeferralBadge, LockedCard, type DeferTarget } from './Deferral'
import { GoalPanel } from './GoalPanel'
import { readPlanner, storageKey, withoutExamples } from './goals'
import { MiniCalendar, Progress } from './Calendar'
import { Statistics } from './Statistics'
import { RepeatManager, type RepeatDraft } from './RepeatTasks'
import { isOpenRule, occurrence, project, revise, scopedPool, stackPool } from './repeats'
import { RecycleBin } from './RecycleBin'
import { historyAfterEmpty, pruneTrash, recover, recycle } from './trash'
import { DayView } from './DayView'
import type { ScheduleResult } from './autoSchedule'
import { planAt } from './timeline'
import { useDrag } from './drag'
import { ThemePicker, useTheme } from './Theme'
import { useTaskOrder } from './preferences'
import { useTaskMotion } from './useTaskMotion'
import { TaskDuration, TaskTick, TimeButton, TimePopover, timeDescription, type TimeTarget } from './TaskTime'
import { priorityNames, type ActualTime, type Category, type Planner, type Task, type WeeklyRule } from './domain/model'
import { addDays, dateKey, dayNumber, monthNumber, monthOf, monthStart, monthTitle, weekOf, weekday, weekdays } from './domain/date'
import './index.css'

const icons: Partial<Record<Category, typeof Tag>> = { fun: Gamepad2, work: BriefcaseBusiness, study: BookOpen, health: Dumbbell, life: Coffee }
function App() {
  const appearance = useTheme()
  const order = useTaskOrder()
  const captureMotion = useTaskMotion()
  const [initial] = useState(readPlanner)
  const [stored, setData] = useState<Planner>(initial ?? { tasks: [], goals: [], rules: [], skipped: [] })
  const [manager, setManager] = useState<{ goalId?: string }>()
  const [draft, setDraft] = useState<RepeatDraft>()
  const [goalPanel, setGoalPanel] = useState<{ id?: string }>()
  const [storageError, setStorageError] = useState(initial === null)
  const canPersist = useRef(initial !== null)
  const history = useRef<Planner[]>([])
  const [today, setToday] = useState(() => dateKey())
  const [cursor, setCursor] = useState(today)
  const [view, setView] = useState<View>('week')
  const [filter, setCategory] = useState<Category | 'all'>('all')
  const categories = categoryOptions(stored)
  const category = findCategory(categories, filter)?.id ?? 'all'
  const categoryFor = (id: Category) => findCategory(categories, id) ?? categories[0]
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
  const week = weekOf(cursor)
  const weekly = view === 'week'
  const daily = view === 'day'
  const dates = view === 'month' ? monthOf(cursor) : week
  const todayColumn = weekly ? week.indexOf(today) : -1
  const data = project(stored, dates)
  const { tasks, goals } = data
  const byId = new Map(tasks.map(t => [t.id, t]))
  const nextById = successors(tasks)
  const latest = latestTasks(tasks, nextById)
  const active = latest.filter(t => !t.cancellation)
  // A Sunday repeat can run into Monday even if its week has never been opened.
  const scheduleSource = daily && cursor === week[0] ? project(data, [addDays(cursor, -7)]) : data
  const stops = (t: Task) => [...priorCards(t, byId), t]
  const isInPeriod = (date: string) => daily ? date === cursor : weekly ? week.includes(date) : date.slice(0, 7) === cursor.slice(0, 7)
  const period = week.includes(today) ? '本周' : '该周'
  const visible = tasks.filter(t => (category === 'all' || t.category === category) &&
    (!hideDone || !t.done || finishing.some(item => item.id === t.id)))
  const pool = stackPool(scopedPool(latest, cursor))
  const demoCount = latest.filter(t => t.demo).length
  const notify = (text: string, undo = true) => setNotice({ text, undo })

  useEffect(() => {
    if (!canPersist.current) return
    try {
      const json = JSON.stringify(stored)
      if (localStorage.getItem(storageKey) !== json) localStorage.setItem(storageKey, json)
      setStorageError(false)
    } catch { setStorageError(true) }
  }, [stored])
  useEffect(() => {
    const tick = setInterval(() => {
      setData(current => pruneTrash(current))
      const next = dateKey()
      if (next !== today) {
        setCursor(current => current === today ? next : current)
        setToday(next)
      }
    }, 30000)
    function sync(e: StorageEvent) {
      if (e.key !== storageKey || e.newValue === null) return
      const data = readPlanner()
      if (data) {
        canPersist.current = true
        setDeferring(undefined)
        // A different tab may have removed or advanced the card being edited.
        setEditing(current => {
          if (!current?.id) return current
          const latest = data.tasks.find(t => t.id === current.id)
          return latest?.previousId === current.previousId && latest?.date === current.date &&
            latest?.cancellation?.at === current.cancellation?.at ? current : undefined
        })
        setData(data)
        history.current = []
        setNotice(undefined)
      }
    }
    window.addEventListener('storage', sync)
    return () => { clearInterval(tick); window.removeEventListener('storage', sync) }
  }, [today])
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
    history.current = [...history.current.slice(-39), stored]
    setData(pruneTrash(next))
    notify(text)
  }
  function restore(next: Planner) {
    next = pruneTrash(next)
    // Write the complete snapshot first. A failed write leaves the UI and history intact.
    try {
      localStorage.setItem(storageKey, JSON.stringify(next))
    } catch { return false }
    canPersist.current = true
    history.current = []
    setData(next)
    setStorageError(false)
    setCategory('all')
    setHideDone(false)
    setFinishing([])
    setSettings(false)
    setDrawer(false)
    notify('已导入备份，当前看板数据已替换', false)
    return true
  }
  function undo() {
    const last = history.current.pop()
    if (last) {
      setData(pruneTrash(last))
      notify('已撤销', false)
    }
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
    if (goalId && !data.rules.some(r => isOpenRule(r, today) && r.template.goalId === goalId)) openRule({ goalId })
    else setManager({ goalId })
  }
  function closeEditor() {
    setEditing(undefined)
    setDraft(undefined)
  }
  function saveRule(rule: WeeklyRule, previous?: WeeklyRule) {
    commit(revise(data, previous, rule, week[0]), previous ? '已修改重复任务' : '已创建重复任务')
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
    const next = task.id ? move(tasks, task.id, task.date, today, { edited: task })
      : [...tasks, { ...task, id: crypto.randomUUID() }]
    commit({ ...data, tasks: next }, !task.date ? '已放入任务池' : task.id ? '任务已更新' : '任务已创建')
    if (task.date && !isInPeriod(task.date)) navigate(task.date)
    if (task.date && category !== 'all' && task.category !== category) setCategory('all')
    if (task.date) setDrawer(false)
    setEditing(undefined)
  }
  function applySchedule({ starts, message }: ScheduleResult) {
    if (!starts.size) return notify(message, false)
    const scheduled = tasks.map(task => {
      const plannedStart = starts.get(task.id)
      return plannedStart ? occurrence(task, { plannedStart, demo: false }) : task
    })
    commit({ ...data, tasks: scheduled }, message)
  }
  function remove(task: Task) {
    const previous = task.previousId && byId.get(task.previousId)
    const next = recycle(data, task.id)
    closeEditor()
    if (next === data) return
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
    if (!canPersist.current || !stored.trash?.length) return false
    const next = { ...stored, trash: [] }
    try {
      localStorage.setItem(storageKey, JSON.stringify(next))
    } catch { return false }
    history.current = historyAfterEmpty(history.current, stored.trash)
    setNotice(undefined)
    setData(next)
    return true
  }
  function restoreDeleted(id: string) {
    const result = recover(data, id)
    setBinOpen(false)
    if (!result) {
      setData(current => pruneTrash(current))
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
    if (change.kind === 'cancel') {
      const cancellation = { at: Date.now(), reason: change.reason.trim() }
      commit({ ...data, tasks: tasks.map(t => t.id === task.id ? occurrence(task, { cancellation }) : t) }, '任务已取消，可在卡片中恢复')
      return
    }
    const { date } = change
    const before = date ? forDay(tasks, date)[0]?.id : pool[0]?.task.id
    const next = move(tasks, task.id, date, today, { before, edited: task, deferReason: change.reason })
    if (next === tasks) return
    commit({ ...data, tasks: next }, date ? '已推迟到 ' + monthNumber(date) + '月' + dayNumber(date) + '日' : '已收回到任务池')
    setDetail('')
    if (date) setDrawer(false)
    showDestination(date)
  }
  function restorePlan(task: Task) {
    closeEditor()
    commit({ ...data, tasks: tasks.map(t => t.id === task.id ? { ...t, cancellation: undefined } : t) }, '已删除取消记录，任务已恢复')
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
  function forDay(list: Task[], date: string, inDetail = false) {
    const items = list.filter(t => t.date === date)
    if (!date || !order.pendingFirst || (hideDone && !inDetail)) return items
    // The saved manual order remains the tie-breaker in both groups.
    const rank = (t: Task) => Number(t.done && (inDetail || !finishing.some(item => item.id === t.id)))
    return items.sort((a, b) => rank(a) - rank(b))
  }
  function changeCompletion(task: Task, done: boolean, actual?: ActualTime) {
    if (byId.get(task.id)?.cancellation) return
    if (task.done !== done) animateCompletion(task)
    let message = '已完成「' + task.title + '」'
    if (!done) message = task.actual ? '已取消完成并清除实际时间' : '已标记为未完成'
    else if (task.done) message = '已保存实际时间'
    const next = tasks.map(t => t.id === task.id ? { ...t, done, actual, demo: actual ? false : t.demo } : t)
    commit({ ...data, tasks: next }, message)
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
    const leavesPreview = view === 'month' && order.pendingFirst && visible.filter(t => t.date === task.date && !t.done).length > 3
    if (animate && order.pendingFirst && (detail || !hideDone)) captureMotion(task, !!detail)
    // Persist immediately, but keep each disappearing card mounted for its check.
    if (animate && !task.done && (hideDone || leavesPreview)) {
      setFinishing(items => [...items, task])
      setTimeout(() => setFinishing(items => items.filter(item => item !== task)), 420)
    }
  }
  const { drag, start } = useDrag<Task>((task, { date, before, zone: zoneName, minute }, gesture) => {
    if (byId.get(task.id)?.cancellation) return
    if (!canSchedule(task, date, today)) {
      notify('已推迟的任务不能移到今天之前', false)
      return
    }
    if (minute !== undefined || zoneName === 'untimed') {
      const plan = minute === undefined ? { plannedStart: undefined, minutes: task.minutes } : planAt(task, minute, gesture)
      if (gesture?.kind === 'create') {
        setEditing({ ...task, ...plan })
        return
      }
      if (date === task.date && task.plannedStart === plan.plannedStart && task.minutes === plan.minutes) return
      const edited = { ...task, ...plan, demo: false }
      const next = move(tasks, task.id, date, today, { edited })
      commit({ ...data, tasks: next }, plan.plannedStart ? '预计 ' + plan.plannedStart + ' 开始' : '已设为待定时间')
      if (category !== 'all' && task.category !== category) setCategory('all')
      if (task.done) setHideDone(false)
      setDrawer(false)
      return
    }
    if (zoneName.startsWith('goal:')) {
      const goal = goals.find(g => 'goal:' + g.id === zoneName)
      if (!goal || task.goalId === goal.id) return
      commit({ ...data, tasks: tasks.map(t => t.id === task.id ? occurrence(t, { goalId: goal.id }) : t) }, '已关联「' + goal.title + '」')
      setDrawer(false)
      return
    }
    // The visual boundary before the first completed card is the end of the
    // pending group, regardless of where that completed card sits in storage.
    if (order.pendingFirst && date && !task.done && before && tasks.find(t => t.id === before)?.done) before = undefined
    // Reordering within the pool moves a whole stack. Scheduling draws one copy.
    const copies = !date && !task.date ? pool.find(stack => stack.task.id === task.id)?.copies : undefined
    const next = copies
      ? copies.reduce((list, copy) => move(list, copy.id, '', today, { before }), tasks)
      : move(tasks, task.id, date, today, { before })
    if (task.date === date) {
      const ids = (list: Task[]) => forDay(list, date, true).map(t => t.id).join(',')
      if (ids(tasks) === ids(next)) return
    }
    commit({ ...data, tasks: next }, task.date === date ? '已调整顺序' : date ? '已安排到 ' + monthNumber(date) + '月' + dayNumber(date) + '日' : '已移回任务池')
    setDrawer(false)
    if (date && !isInPeriod(date)) navigate(date)
    if (date && category !== 'all' && task.category !== category) setCategory('all')
    if (date && task.done) setHideDone(false)
  })
  useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      if (e.target instanceof Element && e.target.closest('dialog')) return
      if (editing || recording || deferring || goalPanel || manager || settings || binOpen || statistics || detail || drag || e.isComposing) return
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault()
        undo()
      } else if (!e.metaKey && !e.ctrlKey && !e.altKey) {
        if (e.key === 'Escape') setDrawer(false)
        if (e.key.toLowerCase() === 'n') { e.preventDefault(); add(drawer ? '' : cursor) }
        if (e.key.toLowerCase() === 't') navigate(today)
      }
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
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
  function card(t: Task, mode: 'pool' | 'day' | 'month' | 'detail', copies = 1) {
    const { tone, label } = categoryFor(t.category)
    const next = nextById.get(t.id)
    if (t.cancellation) return <div className="slot" key={t.id}>
      {line(mode + t.date, t.id)}
      <button className={'card cancelled-card ' + mode} data-task={t.id} aria-label={t.title + '，已取消，查看取消记录'}
        title={t.cancellation.reason || '查看取消记录'} onClick={() => setEditing(t)}>
        <LockKeyhole /><span className="card-title">{t.title}</span>
        {mode !== 'month' && <small>已取消 · {label}</small>}
      </button>
    </div>
    if (next && mode !== 'pool') return <div className="slot" key={t.id}>
      {line(mode + t.date, t.id)}
      <LockedCard task={t} next={next} mode={mode} tone={tone} />
    </div>
    const Icon = icons[t.category] ?? Tag
    const priority = t.priority && priorityNames[t.priority]
    const goal = goals.find(g => g.id === t.goalId)
    const compact = mode === 'month'
    const inPool = mode === 'pool'
    const hasNote = !compact && !inPool && !!t.notes?.trim()
    const deferButton = isOverdue(t, today) && <DeferButton task={t} open={setDeferring} />
    return <div className="slot" key={t.id}>
      {line(mode + t.date, t.id)}
      <article data-task={t.id} {...prioritySurface(t.priority)} data-group={order.pendingFirst ? Number(t.done) : undefined}
        data-leaving={compact && order.pendingFirst && finishing.some(item => item.id === t.id) || undefined}
        className={['card', mode, tone, t.done && 'done', drag?.task.id === t.id && 'source'].filter(Boolean).join(' ')}
        title={[t.title, priority, timeDescription(t), goal && '目标 · ' + goal.title, t.notes].filter(Boolean).join('\n')}
        onPointerDown={e => start(e, t)} onClick={() => setEditing(t)}>
        {inPool && <GripVertical className="grip" />}
        <button className="card-title" aria-description={priority} onClick={e => { e.stopPropagation(); setEditing(t) }}>{t.title}</button>
        {!compact && <div className="tag"><Icon /><span>{label}</span>
          {deferButton}
          {t.done && !t.actual && <TimeButton task={t} record={recordTime} />}
        </div>}
        {compact && deferButton}
        {!compact && <div className="card-meta">
          <TaskDuration task={t} />
          {(goal || (!inPool && t.repeat) || hasNote) && <div className="card-marks">
            {goal && <button title={'查看目标 · ' + goal.title} onPointerDown={e => e.stopPropagation()}
              onClick={e => { e.stopPropagation(); setGoalPanel({ id: goal.id }) }}><GoalSymbol icon={goal.icon} /></button>}
            {!inPool && t.repeat && <Repeat2 aria-label="重复任务" />}
            {hasNote && <NotePreview notes={t.notes} />}
          </div>}
        </div>}
        {inPool && t.repeat && !t.previousId && <span className="pool-repeat"><Repeat2 />{week.includes(today) ? '本周' : week[0].slice(5).replace('-', '/') + ' 起'}待排 {copies} 次</span>}
        {t.previousId && <DeferralBadge stops={stops(t)} />}
        {priority && <span className="priority-dot" title={priority} aria-hidden="true" />}
        {!inPool && <TaskTick task={t} toggle={toggle} record={recordTime} />}
      </article>
    </div>
  }

  function day(date: string, index: number) {
    const list = forDay(visible, date)
    const name = (weekly ? 'day' : 'month') + date
    const outside = !weekly && !isInPeriod(date)
    const shown = weekly ? list : list.slice(0, 3)
    return <section key={date} {...zone(name, date)} className={'day-cell' + (today === date ? ' today' : '') + (outside ? ' outside' : '')}
      onClick={e => { if (!weekly && e.target === e.currentTarget) add(date) }}>
      <header>
        <button className="day-date" onClick={() => setDetail(date)} title="查看当天安排">
          {weekly && <span>周{weekdays[weekday(date)]}</span>}
          <b>{weekly && monthNumber(date) !== monthNumber(cursor) ? monthNumber(date) + '/' : ''}{dayNumber(date)}</b>
        </button>
        <button className="icon plus" aria-label={date + ' 新建任务'} onClick={() => add(date)}><Plus /></button>
      </header>
      {shown.map(t => card(t, weekly ? 'day' : 'month'))}
      {line(name)}
      {weekly && <button className="add-here" onClick={() => add(date)}><Plus />添加任务</button>}
      {index < todayColumn && <div className="past-day-shade" aria-hidden="true"
        style={{ animationDelay: 90 + index * 220 + 'ms' }} />}
      {!weekly && list.length > shown.length && <button className="more" onClick={() => setDetail(date)}>+{list.length - shown.length} 项</button>}
    </section>
  }

  const shift = (step: number) => navigate(view === 'month' ? monthStart(cursor, step) : addDays(cursor, step * (daily ? 1 : 7)))
  return <div data-theme={appearance.theme} className={'app' + (collapsed ? ' collapsed' : '') + (drawer ? ' drawer' : '')}>
    {drawer && <button aria-label="关闭侧边栏" className="scrim" onClick={() => setDrawer(false)} />}
    <aside>
      <div className="brand">
        <svg className="brand-mark" viewBox="0 0 36 36" aria-hidden="true">
          <rect width="36" height="36" rx="11" fill="var(--primary)" />
          <path fill="var(--on-primary)" d="M8 16 14 7h15l-6 9Z" />
          <path fill="var(--mark-detail)" d="M7 29l6-9h15l-6 9Z" />
        </svg>
        Strick Mode
        <button className="icon desktop" aria-label="收起侧边栏" onClick={() => setCollapsed(true)}><PanelLeftClose /></button>
        <button className="icon mobile" aria-label="关闭" onClick={() => setDrawer(false)}><X /></button>
      </div>
      <MiniCalendar {...{ today, cursor, view, navigate, zone: target?.zone }} />
      <section className="pool-section" {...zone('pool', '')}>
        <header><Inbox /><h2>任务池</h2><span className="count">{pool.length}</span>
          <button className="icon repeat-entry" title="重复任务" aria-label="管理重复任务" onClick={() => openManager()}><Repeat2 /></button>
          <button className="icon" aria-label="添加到任务池" onClick={() => add('')}><Plus /></button>
        </header>
        <PoolList pool={pool} categories={categories} line={before => line('pool', before)}
          renderCard={({ task, copies }) => card(task, 'pool', copies.length)} />
      </section>
      <button className="bin-entry" aria-label="回收站" aria-haspopup="dialog" onClick={() => {
        setData(current => pruneTrash(current))
        setBinOpen(true)
      }}>
        <Trash2 />回收站
        {!!stored.trash?.length && <span className="count">{stored.trash.length}</span>}
      </button>
      <button className="settings" onClick={() => setSettings(true)}><Settings2 />看板设置</button>
    </aside>

    <main>
      <header className="toolbar">
        <button className="icon mobile" {...zone('pool-shortcut', '')} aria-label="打开任务池" onClick={() => setDrawer(true)}>{drag ? <Inbox /> : <Menu />}</button>
        {collapsed && <button className="icon desktop" aria-label="展开侧边栏" onClick={() => setCollapsed(false)}><PanelLeftOpen /></button>}
        <h1>{daily ? <>
          <span className="day-year">{cursor.slice(0, 4)}年</span>{monthNumber(cursor)}月{dayNumber(cursor)}日
          <small>周{weekdays[weekday(cursor)]}</small>
        </> : monthTitle(cursor)}</h1>
        <div className="arrows">
          <button className="icon" aria-label={daily ? '前一天' : weekly ? '上一周' : '上个月'} onClick={() => shift(-1)}><ChevronLeft /></button>
          <button className="icon" aria-label={daily ? '后一天' : weekly ? '下一周' : '下个月'} onClick={() => shift(1)}><ChevronRight /></button>
        </div>
        <button className="today-button" title="回到今天 (T)" onClick={() => navigate(today)}>今天</button>
        <div className="view-switch">
          <button aria-label="日视图" aria-pressed={daily} onClick={() => setView('day')}><CalendarRange /><span>日<span>视图</span></span></button>
          <button aria-label="周视图" aria-pressed={weekly} onClick={() => setView('week')}><Columns3 /><span>周<span>视图</span></span></button>
          <button aria-label="月视图" aria-pressed={view === 'month'} onClick={() => setView('month')}><CalendarDays /><span>月<span>视图</span></span></button>
        </div>
        <button className="primary" title="新建任务 (N)" onClick={() => add(cursor)}><Plus /><span>新建任务</span></button>
      </header>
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
        <button className="icon undo" title="撤销 (⌘/Ctrl + Z)" aria-label="撤销" disabled={!history.current.length} onClick={undo}><Undo2 /></button>
        <button className="goals-button" aria-label="我的目标" onClick={() => setGoalPanel({})}><Target /><span>我的目标</span></button>
        <button className="stats-button" aria-label="统计" title="统计面板" onClick={() => setStatistics(true)}><ChartColumn /><span>统计</span></button>
        <button className="visibility" aria-pressed={hideDone} title={hideDone ? '显示已完成' : '隐藏已完成'} onClick={() => setHideDone(!hideDone)}>
          {hideDone ? <EyeOff /> : <Eye />}<span>{hideDone ? '显示已完成' : '隐藏已完成'}</span>
        </button>
      </nav>
      {daily ? <DayView date={cursor} today={today} tasks={forDay(visible, cursor)} draft={newTask(cursor)}
        schedule={{ active: scheduleSource === data ? active : activeTasks(scheduleSource.tasks), categories, filter: category, apply: applySchedule }}
        {...{ nextById, categoryFor, toggle, start, drag }} edit={setEditing} record={recordTime} defer={setDeferring}
        overUntimed={target?.zone === 'untimed'} blocked={!!blocked} /> :
        <div className="board-scroll" data-scroll ref={board}>
          <div className={weekly ? 'week-board' : 'month-board'} data-hide-done={hideDone || undefined}>
            {!weekly && weekdays.map(d => <div className="weekday" key={d}>周{d}</div>)}
            {dates.map(day)}
          </div>
        </div>}
    </main>
    {statistics && <Statistics data={stored} cursor={cursor} today={today} view={view} close={() => setStatistics(false)}
      openDay={date => { setStatistics(false); navigate(date); setDetail(date) }} />}
    {detail && <Dialog title={monthNumber(detail) + '月' + dayNumber(detail) + '日 周' + weekdays[weekday(detail)]} close={() => setDetail('')}>
      <div className="detail-list" {...zone('detail' + detail, detail)} data-scroll>
        {forDay(tasks, detail, true).map(t => card(t, 'detail'))}
        {line('detail' + detail)}
        <button className="add-here" onClick={() => add(detail)}><Plus />添加任务</button>
        {ghost}
      </div>
      {!daily && <button className="goto" onClick={() => { setCursor(detail); setView('day'); setDetail('') }}>在日视图打开 <ArrowUpRight /></button>}
      {!weekly && <button className="goto" onClick={() => { setCursor(detail); setView('week'); setDetail('') }}>在周视图打开 <ArrowUpRight /></button>}
    </Dialog>}
    {goalPanel && <GoalPanel data={data} initialGoalId={goalPanel.id} cursor={cursor} close={() => setGoalPanel(undefined)} commit={commit}
      repeat={openManager} editTask={setEditing} toggle={toggle} record={recordTime} addTask={goalId => add(cursor, goalId)} />}
    {deferring && <DeferPopover target={deferring} today={today} close={() => setDeferring(undefined)}
      save={change => changePlan(deferring.task, change)} />}
    {recording && <TimePopover target={recording} close={() => setRecording(undefined)} save={actual => {
      changeCompletion(recording.task, true, actual)
      setRecording(undefined)
    }} />}
    {manager && <RepeatManager today={today} rules={data.rules} goals={goals} monday={week[0]} goalId={manager.goalId}
      edit={openRule} stop={rule => commit(revise(data, rule, undefined, week[0]), '已停止重复')} close={() => setManager(undefined)} />}
    {editing && <Editor data={stored} cursor={cursor} draft={draft} saveRule={saveRule} stops={stops(byId.get(editing.id) ?? editing)}
      saveCategories={next => commit(next, '已更新分类')}
      newGoal={goal => commit({ ...data, goals: [goal, ...goals] }, '目标已创建')} initial={editing} today={today} close={closeEditor} save={save}
      changePlan={changePlan} restorePlan={() => restorePlan(editing)} remove={() => remove(editing)} />}
    {binOpen && <RecycleBin items={stored.trash ?? []} categories={categories} today={today}
      close={() => setBinOpen(false)} restore={restoreDeleted} empty={emptyTrash} />}
    {settings && <Dialog title="看板设置" close={() => setSettings(false)}>
      <div className="settings-body">
        <ThemePicker {...appearance} />
        <BoardSwitch checked={order.pendingFirst} label="优先显示未完成" toggle={order.toggle}>
          <span><strong>优先显示未完成</strong><small>每天的已完成任务自动排到下方，关闭后恢复手动顺序。</small></span>
          <i aria-hidden="true" />
        </BoardSwitch>
        {order.unsaved && <p role="alert">浏览器未能保存排序偏好，本次页面仍可使用。</p>}
        <div className="options">
          <h3>本地数据</h3>
          <p>数据保存在当前浏览器。导出的备份包含回收站中的任务，导入前建议先备份。</p>
        </div>
        <BackupImport restore={restore} />
        <div className="options">
          <a href={'data:application/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(stored, null, 2))} download={'strick-mode-' + today + '.json'}>导出任务和目标</a>
          {(demoCount > 0 || goals.some(g => g.demo)) && <button onClick={() => { commit(withoutExamples(data), '已清除示例数据'); setSettings(false); setDrawer(false) }}>清除示例数据</button>}
          <h3>快捷操作</h3><p>拖动任务可以排序、改期或放回任务池，也可以直接拖到小日历。拖到顶部任一目标上即可关联，任务日期保持不变。</p>
          <p>日视图里，把任务拖到时间轴安排开始时间，拉伸底边调整用时。点空白处或拖出一段时间可新建任务。触屏先长按半秒。</p>
          <p>打开未完成任务，点「计划有变」可提前推迟或取消，并记录原因。点灰色卡片删除取消记录即可恢复。</p>
          <p>拖动未过期的任务只调整日期。过期后改到今天、未来或任务池，会新增推迟记录。删除最新安排可恢复上一步。</p>
          <p>长按完成圆圈或聚焦后按 Shift + Enter，记录实际时间。已完成的任务也能点击分类旁的秒表补记。</p>
          <p className="mobile">长按卡片分类或任务池的六点手柄约半秒，看到卡片浮起后再拖动。拖到左上角可放回任务池。直接滑动卡片可以滚动看板。</p>
          <p>N 新建任务　 T 回到今天　 ⌘ / Ctrl + Z 撤销</p>
        </div>
      </div>
    </Dialog>}
    {notice && <div className="toast" role="status"><span>{notice.text}</span>{notice.undo && <button onClick={undo}>撤销</button>}</div>}
    {!detail && ghost}
  </div>
}

createRoot(document.getElementById('root')!).render(<App />)
