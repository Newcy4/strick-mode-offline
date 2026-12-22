import { useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight, Target, Plus } from 'lucide-react'
import { GoalMeter } from './GoalPanel'
import { goalStats, type Goal } from './goals'
import { dayNumber, duration, monthNumber, monthOf, monthStart, monthTitle, weekdays, weekOf, type View, type Task } from './planner'

type CalendarProps = {
  today: string
  cursor: string
  navigate: (date: string) => void
  zone?: string
  view: View
}

export function MiniCalendar({ today, cursor, navigate, zone, view }: CalendarProps) {
  const [month, setMonth] = useState(cursor)
  const week = weekOf(cursor)
  useEffect(() => setMonth(cursor), [cursor])
  return <section className="mini">
    <header>
      <strong>{monthTitle(month)}</strong>
      <button className="icon" aria-label="小日历上个月" onClick={() => setMonth(monthStart(month, -1))}><ChevronLeft /></button>
      <button className="icon" aria-label="小日历下个月" onClick={() => setMonth(monthStart(month, 1))}><ChevronRight /></button>
    </header>
    <div className="mini-grid">
      {weekdays.map(d => <span key={d}>{d}</span>)}
      {monthOf(month).map(date => <button key={date} data-zone={'mini-' + date} data-date={date}
        className={[
          date.slice(0, 7) !== month.slice(0, 7) && 'outside',
          view === 'week' && week.includes(date) && 'in-week',
          today === date && 'today', date === cursor && 'current',
          zone === 'mini-' + date && 'over',
        ].filter(Boolean).join(' ')}
        aria-label={date} onClick={() => { setMonth(date); navigate(date) }}>
        <span>{dayNumber(date)}</span></button>)}
    </div>
  </section>
}

type ProgressProps = {
  tasks: Task[]
  week: string[]
  period: string
  cursor: string
  today: string
  goal?: Goal
  openGoals: () => void
  openDay: (date: string) => void
  drop: { 'data-zone': string; 'data-date': string; 'data-over'?: boolean }
}

export function Progress({ tasks, period, week, cursor, today, goal, openGoals, openDay, drop }: ProgressProps) {
  const scheduled = tasks.filter(t => week.includes(t.date))
  const done = scheduled.filter(t => t.done).length
  const percent = scheduled.length ? Math.round(done / scheduled.length * 100) : 0
  const date = week.includes(today) ? today : cursor
  const remaining = scheduled.filter(t => t.date === date && !t.done)
  const minutes = remaining.reduce((sum, t) => sum + t.minutes, 0)
  const dateLabel = date === today ? '今日' : monthNumber(date) + '月' + dayNumber(date) + '日'
  return <section className="progress">
    <div className="week-summary">
      <div className="ring">
        <svg viewBox="0 0 88 88" aria-hidden="true">
          <circle cx="44" cy="44" r="39" fill="none" stroke="#fff" strokeOpacity=".8" strokeWidth="8" />
          <circle cx="44" cy="44" r="39" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="8"
            pathLength="100" strokeDasharray={percent + ' 100'} transform="rotate(-90 44 44)" />
        </svg>
        <b>{percent}<small>%</small></b>
      </div>
      <div><h2>{period}进度</h2><p>已完成 {done} / {scheduled.length} 项</p></div>
    </div>
    <button className="day-summary" onClick={() => openDay(date)}>
      <strong>{dateLabel}待办 {remaining.length} 项<ChevronRight /></strong>
      <span>{remaining.length ? minutes ? '预计 ' + duration(minutes) : '暂未估时' :
        scheduled.some(t => t.date === date) ? '已全部完成' : '暂无安排'}</span>
    </button>
    <button className="goal-summary" onClick={openGoals} {...(goal ? drop : {})}
      title={goal ? goal.title + ' · 拖动任务到此处关联' : '创建目标'}>
      <strong><Target /><span>{goal ? goal.title : '设定目标'}</span>{goal ? <ChevronRight /> : <Plus />}</strong>
      {goal ? <GoalMeter goal={goal} stats={goalStats(goal, tasks, cursor)} /> : <span>关联任务，跟踪进度</span>}
    </button>
  </section>
}
