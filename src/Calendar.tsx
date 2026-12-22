import { useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { dayNumber, monthOf, monthStart, monthTitle, weekdays, weekOf, type View, type Task } from './planner'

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

export function Progress({ tasks, period }: { tasks: Task[]; period: string }) {
  const done = tasks.filter(t => t.done).length
  const percent = tasks.length ? Math.round(done / tasks.length * 100) : 0
  return <section className="progress">
    <div className="ring">
      <svg viewBox="0 0 88 88" aria-hidden="true">
        <circle cx="44" cy="44" r="39" fill="none" stroke="#fff" strokeOpacity=".8" strokeWidth="8" />
        <circle cx="44" cy="44" r="39" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="8"
          pathLength="100" strokeDasharray={percent + ' 100'} transform="rotate(-90 44 44)" />
      </svg>
      <b>{percent}<small>%</small></b>
    </div>
    <div><h2>{period}进度</h2>
      <p>已完成 <b>{done}</b> / {tasks.length} 项任务</p>
    </div>
  </section>
}
