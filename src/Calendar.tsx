import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { ChevronLeft, ChevronRight, Target, Plus } from 'lucide-react'
import { GoalSymbol } from './GoalIcon'
import { GoalMeter } from './GoalPanel'
import { goalStats } from './goals'
import { type View } from './planner'
import type { Goal, Task } from './domain/model'
import { dayNumber, duration, monthNumber, monthOf, monthStart, monthTitle, weekOf, weekdays } from './domain/date'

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
  goals: Goal[]
  draggingOverGoal: boolean
  openGoals: (id?: string) => void
  openDay: (date: string) => void
  drop: (id: string) => { 'data-zone': string; 'data-date': string; 'data-over'?: boolean }
}

export function ProgressRing({ percent }: { percent: number }) {
  return <div className="progress-ring">
    <svg viewBox="0 0 88 88" aria-hidden="true">
      <circle cx="44" cy="44" r="39" fill="none" stroke="#fff" strokeOpacity=".8" strokeWidth="8" />
      <circle cx="44" cy="44" r="39" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="8"
        pathLength="100" strokeDasharray={percent + ' 100'} transform="rotate(-90 44 44)" />
    </svg>
    <b>{percent}<small>%</small></b>
  </div>
}

export function Progress({ tasks, period, week, cursor, today, goals, draggingOverGoal, openGoals, openDay, drop }: ProgressProps) {
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)
  const panel = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const [keepRows, setKeepRows] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const more = goals.length > 3
  const expanded = more && (hovered || focused || draggingOverGoal)
  const shown = expanded || keepRows ? goals : goals.slice(0, 3)
  useEffect(() => {
    if (!expanded) {
      if (!keepRows) return
      // Keep the rows in place until the closing transition finishes. A quick
      // re-entry reverses the transition and cancels this cleanup.
      let cancelled = false
      const transitions = panel.current?.getAnimations() ?? []
      Promise.allSettled(transitions.map(t => t.finished)).then(() => {
        if (!cancelled) {
          setKeepRows(false)
          setScrolled(false)
        }
      })
      return () => { cancelled = true }
    }
    if (!keepRows) {
      list.current?.scrollTo(0, 0)
      setKeepRows(true)
    }
  }, [expanded, keepRows])
  useEffect(() => {
    if (!expanded) return
    function dismiss(event: KeyboardEvent) {
      if (event.key !== 'Escape') return
      setHovered(false)
      setFocused(false)
    }
    window.addEventListener('keydown', dismiss)
    return () => window.removeEventListener('keydown', dismiss)
  }, [expanded])
  const scheduled = tasks.filter(t => week.includes(t.date))
  const done = scheduled.filter(t => t.done).length
  const percent = scheduled.length ? Math.round(done / scheduled.length * 100) : 0
  const date = week.includes(today) ? today : cursor
  const remaining = scheduled.filter(t => t.date === date && !t.done)
  const minutes = remaining.reduce((sum, t) => sum + t.minutes, 0)
  const dateLabel = date === today ? '今日' : monthNumber(date) + '月' + dayNumber(date) + '日'
  function goalContent(goal: Goal) {
    return <>
      <strong><GoalSymbol icon={goal.icon} /><span>{goal.title}</span></strong>
      <GoalMeter goal={goal} stats={goalStats(goal, tasks, cursor)} />
      <ChevronRight />
    </>
  }

  return <section className="progress">
    <div className="week-summary">
      <ProgressRing percent={percent} />
      <div><h2>{period}进度</h2><p><span>已完成 </span>{done} / {scheduled.length} 项</p></div>
    </div>
    <button className="day-summary" onClick={() => openDay(date)}>
      <strong>{dateLabel}待办 {remaining.length} 项<ChevronRight /></strong>
      <span>{remaining.length ? minutes ? '预计 ' + duration(minutes) : '暂未估时' :
        scheduled.some(t => t.date === date) ? '已全部完成' : '暂无安排'}</span>
    </button>
    <div className={'goal-summaries' + (more ? ' has-more' : '')}
      onPointerEnter={e => { if (e.pointerType === 'mouse') setHovered(true) }}
      onPointerLeave={() => setHovered(false)}
      onFocus={e => { if (e.target.matches(':focus-visible')) setFocused(true) }}
      onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setFocused(false) }}>
      {scrolled && <div className="goal-backdrop" aria-hidden="true">
        {goals.slice(0, 3).map(goal => <div className="goal-line" key={goal.id}>{goalContent(goal)}</div>)}
      </div>}
      {!!goals.length && <div ref={panel} className={'goal-panel' + (expanded ? ' is-open' : '')}
        style={{ '--goal-count': goals.length } as CSSProperties}>
        <div ref={list} className={'goal-list' + (expanded ? ' expanded-list' : '')} data-scroll={expanded || undefined}
          onScroll={e => setScrolled(e.currentTarget.scrollTop > 0)}>
          {shown.map((goal, index) => <button className="goal-summary goal-line" key={goal.id}
            inert={!expanded && (scrolled || index >= 3)} onClick={() => openGoals(goal.id)} {...drop(goal.id)}
            title={goal.title}>{goalContent(goal)}</button>)}
        </div>
      </div>}
      {!goals.length && <button className="goal-empty" onClick={() => openGoals()}>
        <strong><Target />设定目标<Plus /></strong>
        <span>关联任务，跟踪进度</span>
      </button>}
    </div>
  </section>
}
