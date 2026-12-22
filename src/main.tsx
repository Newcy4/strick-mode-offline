import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowUpRight, BookOpen, BriefcaseBusiness, CalendarDays, Check, ChevronLeft, ChevronRight,
  Clock3, Coffee, Columns3, Dumbbell, Eye, EyeOff, GripVertical, Inbox, Menu,
  PanelLeftClose, PanelLeftOpen, Plus, Settings2, StickyNote, Undo2, X,
} from 'lucide-react'
import {
  addDays, categories, dateKey, dayNumber, duration, examples, key, labels,
  monthNumber, monthOf, monthStart, monthTitle, move, weekday, weekdays, weekOf,
  type Category, type Task, type View,
} from './planner'
import { Editor, Dialog } from './Editor'
import { MiniCalendar, Progress } from './Calendar'
import { useDrag } from './drag'
import './styles.css'

const icons = { work: BriefcaseBusiness, study: BookOpen, health: Dumbbell, life: Coffee }
function readTasks() {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return examples(dateKey())
    const data: Task[] = JSON.parse(raw)
    if (Array.isArray(data) && data.every(t => categories.includes(t.category) && typeof t.date === 'string')) return data
  } catch { /* Keep the original storage intact if it cannot be read. */ }
  return null
}
function App() {
  const [initial] = useState(readTasks)
  const [tasks, setTasks] = useState(initial ?? [])
  const [storageError, setStorageError] = useState(initial === null)
  const history = useRef<Task[][]>([])
  const [today, setToday] = useState(() => dateKey())
  const [cursor, setCursor] = useState(today)
  const [view, setView] = useState<View>('week')
  const [category, setCategory] = useState<Category | 'all'>('all')
  const [hideDone, setHideDone] = useState(false)
  const [collapsed, setCollapsed] = useState(false)
  const [drawer, setDrawer] = useState(false)
  const [settings, setSettings] = useState(false)
  const [detail, setDetail] = useState('')
  const [editing, setEditing] = useState<Task>()
  const [notice, setNotice] = useState<{ text: string; undo: boolean }>()
  const board = useRef<HTMLDivElement>(null)
  const week = weekOf(cursor)
  const weekly = view === 'week'
  const dates = weekly ? week : monthOf(cursor)
  const isInPeriod = (date: string) => weekly ? week.includes(date) : date.slice(0, 7) === cursor.slice(0, 7)
  const period = (isInPeriod(today) ? '本' : '该') + (weekly ? '周' : '月')
  const visible = tasks.filter(t => (category === 'all' || t.category === category) && !(hideDone && t.done))
  const pool = tasks.filter(t => !t.date)
  const demoCount = tasks.filter(t => t.demo).length
  const notify = (text: string, undo = true) => setNotice({ text, undo })

  useEffect(() => {
    if (initial === null) return
    try {
      localStorage.setItem(key, JSON.stringify(tasks))
      setStorageError(false)
    } catch { setStorageError(true) }
  }, [tasks, initial])
  useEffect(() => {
    const tick = setInterval(() => setToday(dateKey()), 30000)
    function sync(e: StorageEvent) {
      if (e.key !== key || e.newValue === null) return
      const data = readTasks()
      if (data) {
        setTasks(data)
        history.current = []
        setNotice(undefined)
      }
    }
    window.addEventListener('storage', sync)
    return () => { clearInterval(tick); window.removeEventListener('storage', sync) }
  }, [])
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
  function commit(next: Task[], text: string) {
    history.current = [...history.current.slice(-39), tasks]
    setTasks(next)
    notify(text)
  }
  function undo() {
    const last = history.current.pop()
    if (last) {
      setTasks(last)
      notify('已撤销', false)
    }
  }
  function add(date: string) {
    setEditing({ id: '', date, title: '', notes: '', done: false, minutes: 30, category: category === 'all' ? 'work' : category })
  }
  function save(task: Task) {
    const next = task.id ? tasks.map(t => t.id === task.id ? task : t) : [...tasks, { ...task, id: crypto.randomUUID() }]
    commit(next, !task.date ? '已放入任务池' : task.id ? '任务已更新' : '任务已创建')
    if (task.date && !isInPeriod(task.date)) navigate(task.date)
    if (task.date && category !== 'all' && task.category !== category) setCategory('all')
    if (task.date) setDrawer(false)
    setEditing(undefined)
  }
  function toggle(task: Task) {
    commit(tasks.map(t => t.id === task.id ? { ...t, done: !t.done } : t), task.done ? '已标记为未完成' : '已完成「' + task.title + '」')
  }
  const { drag, start } = useDrag((task, date, before) => {
    const next = move(tasks, task.id, date, before)
    if (task.date === date) {
      const order = (list: Task[]) => list.filter(t => t.date === date).map(t => t.id).join(',')
      if (order(tasks) === order(next)) return
    }
    commit(next, task.date === date ? '已调整顺序' : date ? '已安排到 ' + monthNumber(date) + '月' + dayNumber(date) + '日' : '已移回任务池')
    setDrawer(false)
    if (date && !isInPeriod(date)) navigate(date)
    if (date && category !== 'all' && task.category !== category) setCategory('all')
    if (date && task.done) setHideDone(false)
  })
  useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      if (editing || settings || detail || drag || e.isComposing) return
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

  function zone(name: string, date: string) {
    return { 'data-zone': name, 'data-date': date, 'data-over': drag?.target?.zone === name || undefined }
  }
  function line(name: string, before?: string) {
    return drag?.target?.zone === name && drag.target.before === before ? <div className="insert" /> : null
  }
  function card(t: Task, mode: 'pool' | 'day' | 'month' | 'detail') {
    const Icon = icons[t.category]
    const compact = mode === 'month'
    const inPool = mode === 'pool'
    return <div className="slot" key={t.id}>
      {line(mode + t.date, t.id)}
      <article data-task={t.id} className={['card', mode, t.category, t.done && 'done', drag?.task.id === t.id && 'source'].filter(Boolean).join(' ')}
        title={t.title + (t.notes ? '\n' + t.notes : '')}
        onPointerDown={e => start(e, t)} onClick={() => setEditing(t)}>
        {inPool && <GripVertical className="grip" />}
        <button className="card-title" onClick={e => { e.stopPropagation(); setEditing(t) }}>{t.title}</button>
        {!compact && <div className="tag"><Icon />{labels[t.category]}</div>}
        {!compact && !!t.minutes && <div className="duration"><Clock3 />{duration(t.minutes)}</div>}
        {!compact && !inPool && t.notes && <StickyNote className="note" />}
        {!inPool && <button className="tick" aria-label={(t.done ? '取消完成 ' : '完成 ') + t.title}
          aria-pressed={t.done} onPointerDown={e => e.stopPropagation()}
          onClick={e => { e.stopPropagation(); toggle(t) }}><Check /></button>}
      </article>
    </div>
  }

  function day(date: string) {
    const list = visible.filter(t => t.date === date)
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
      {!weekly && list.length > shown.length && <button className="more" onClick={() => setDetail(date)}>+{list.length - shown.length} 项</button>}
    </section>
  }

  const shift = (step: number) => navigate(weekly ? addDays(cursor, step * 7) : monthStart(cursor, step))
  return <div className={'app' + (collapsed ? ' collapsed' : '') + (drawer ? ' drawer' : '')}>
    {drawer && <button aria-label="关闭侧边栏" className="scrim" onClick={() => setDrawer(false)} />}
    <aside>
      <div className="brand"><img src="/mark.svg" alt="" />Strick Mode
        <button className="icon desktop" aria-label="收起侧边栏" onClick={() => setCollapsed(true)}><PanelLeftClose /></button>
        <button className="icon mobile" aria-label="关闭" onClick={() => setDrawer(false)}><X /></button>
      </div>
      <MiniCalendar {...{ today, cursor, view, navigate, zone: drag?.target?.zone }} />
      <section className="pool-section" {...zone('pool', '')}>
        <header><Inbox /><h2>任务池</h2><span className="count">{pool.length}</span>
          <button className="icon" aria-label="添加到任务池" onClick={() => add('')}><Plus /></button>
        </header>
        <div className="pool-list" data-scroll>
          {pool.map(t => card(t, 'pool'))}
          {line('pool')}
          {!pool.length && <p className="empty">把暂未安排的任务放在这里</p>}
          <button className="add-here" onClick={() => add('')}><Plus />添加任务</button>
        </div>
      </section>
      <button className="settings" onClick={() => setSettings(true)}><Settings2 />看板设置</button>
    </aside>

    <main>
      <header className="toolbar">
        <button className="icon mobile" {...zone('pool-shortcut', '')} aria-label="打开任务池" onClick={() => setDrawer(true)}>{drag ? <Inbox /> : <Menu />}</button>
        {collapsed && <button className="icon desktop" aria-label="展开侧边栏" onClick={() => setCollapsed(false)}><PanelLeftOpen /></button>}
        <h1>{monthTitle(cursor)}</h1>
        <div className="arrows">
          <button className="icon" aria-label={weekly ? '上一周' : '上个月'} onClick={() => shift(-1)}><ChevronLeft /></button>
          <button className="icon" aria-label={weekly ? '下一周' : '下个月'} onClick={() => shift(1)}><ChevronRight /></button>
        </div>
        <button className="today-button" title="回到今天 (T)" onClick={() => navigate(today)}>今天</button>
        <div className="view-switch">
          <button aria-pressed={weekly} onClick={() => setView('week')}><Columns3 />周视图</button>
          <button aria-pressed={!weekly} onClick={() => setView('month')}><CalendarDays />月视图</button>
        </div>
        <button className="primary" title="新建任务 (N)" onClick={() => add(cursor)}><Plus /><span>新建任务</span></button>
      </header>
      {storageError && <p role="alert">无法保存到浏览器，请先在看板设置中导出任务。</p>}
      {weekly && <Progress tasks={tasks.filter(t => isInPeriod(t.date))} period={period} />}
      <nav className="filters">
        <button aria-pressed={category === 'all'} onClick={() => setCategory('all')}>全部</button>
        {categories.map(c => <button key={c} className={c} aria-pressed={category === c} onClick={() => setCategory(c)}><i />{labels[c]}</button>)}
        <button className="icon undo" title="撤销 (⌘/Ctrl + Z)" aria-label="撤销" disabled={!history.current.length} onClick={undo}><Undo2 /></button>
        <button className="visibility" aria-pressed={hideDone} title={hideDone ? '显示已完成' : '隐藏已完成'} onClick={() => setHideDone(!hideDone)}>
          {hideDone ? <EyeOff /> : <Eye />}<span>{hideDone ? '显示已完成' : '隐藏已完成'}</span>
        </button>
      </nav>
      <div className="board-scroll" data-scroll ref={board}>
        <div className={weekly ? 'week-board' : 'month-board'}>
          {!weekly && weekdays.map(d => <div className="weekday" key={d}>周{d}</div>)}
          {dates.map(day)}
        </div>
      </div>
    </main>
    {detail && <Dialog title={monthNumber(detail) + '月' + dayNumber(detail) + '日 周' + weekdays[weekday(detail)]} close={() => setDetail('')}>
      <div className="detail-list" {...zone('detail' + detail, detail)} data-scroll>
        {tasks.filter(t => t.date === detail).map(t => card(t, 'detail'))}
        {line('detail' + detail)}
        <button className="add-here" onClick={() => add(detail)}><Plus />添加任务</button>
        {drag && <div className={'ghost ' + drag.task.category} style={{ left: drag.x, top: drag.y }}>{drag.task.title}</div>}
      </div>
      {!weekly && <button className="goto" onClick={() => { setCursor(detail); setView('week'); setDetail('') }}>在周视图打开 <ArrowUpRight /></button>}
    </Dialog>}
    {editing && <Editor initial={editing} today={today} close={() => setEditing(undefined)} save={save}
      remove={() => { commit(tasks.filter(t => t.id !== editing.id), '已删除任务'); setEditing(undefined) }} />}
    {settings && <Dialog title="看板设置" close={() => setSettings(false)}>
      <div className="options">
        <h3>本地数据</h3><p>任务只保存在当前浏览器。清除网站数据前，请先导出备份。</p>
        <a href={'data:application/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(tasks, null, 2))} download={'strick-mode-' + today + '.json'}>导出全部任务</a>
        {demoCount > 0 && <button onClick={() => { commit(tasks.filter(t => !t.demo), '已清除示例任务'); setSettings(false); setDrawer(false) }}>清除 {demoCount} 项示例任务</button>}
        <h3>快捷操作</h3><p>拖动任务可以排序、改期或放回任务池，也可以直接拖到小日历。点击任务可编辑日期和备注。</p>
        <p className="mobile">在触摸屏上，拖动卡片的分类图标或任务池的六点手柄来安排任务，拖到左上角可放回任务池。滑动标题可以滚动列表。</p>
        <p>N 新建任务　 T 回到今天　 ⌘ / Ctrl + Z 撤销</p>
      </div>
    </Dialog>}
    {notice && <div className="toast" role="status"><span>{notice.text}</span>{notice.undo && <button onClick={undo}>撤销</button>}</div>}
    {drag && !detail && <div className={'ghost ' + drag.task.category} style={{ left: drag.x, top: drag.y }}>{drag.task.title}</div>}
  </div>
}

createRoot(document.getElementById('root')!).render(<App />)
