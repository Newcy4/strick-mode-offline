import { CalendarDays, CalendarRange, ChevronLeft, ChevronRight, Columns2, Columns3, Inbox, Menu, PanelLeftOpen, Plus } from 'lucide-react'
import { addDays, dayNumber, monthNumber, monthStart, monthTitle, weekday, weekdays } from '../domain/date'
import type { View } from '../domain/planner'

type Props = {
  view: View
  canSplit: boolean
  setView: (view: View) => void
  cursor: string
  today: string
  navigate: (date: string) => void
  collapsed: boolean
  expand: () => void
  openDrawer: () => void
  dragging: boolean
  overShortcut: boolean
  add: () => void
}

export function Toolbar({ view, setView, canSplit, cursor, today, navigate, collapsed, expand, openDrawer, dragging, overShortcut, add }: Props) {
  const daily = view === 'day' || view === 'split'
  const weekly = view === 'week'
  const shift = (step: number) => navigate(view === 'month' ? monthStart(cursor, step) : addDays(cursor, step * (daily ? 1 : 7)))
  return <header className="toolbar">
    <button className="icon mobile" data-zone="pool-shortcut" data-date="" data-over={overShortcut || undefined} aria-label="打开任务池" onClick={openDrawer}>{dragging ? <Inbox /> : <Menu />}</button>
    {collapsed && <button className="icon desktop" aria-label="展开侧边栏" onClick={expand}><PanelLeftOpen /></button>}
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
      <button aria-label="日视图" aria-pressed={view === 'day'} onClick={() => setView('day')}><CalendarRange /><span>日<span>视图</span></span></button>
      <button aria-label="周视图" aria-pressed={weekly} onClick={() => setView('week')}><Columns3 /><span>周<span>视图</span></span></button>
      {canSplit && <button aria-label="日/周视图" aria-pressed={view === 'split'} onClick={() => setView('split')}><Columns2 />日/周视图</button>}
      <button aria-label="月视图" aria-pressed={view === 'month'} onClick={() => setView('month')}><CalendarDays /><span>月<span>视图</span></span></button>
    </div>
    <button className="primary" title="新建任务 (N)" onClick={add}><Plus /><span>新建任务</span></button>
  </header>
}
