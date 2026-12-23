import { useState } from 'react'
import { ArrowRight, CalendarClock, ChevronUp, CornerDownRight, History, Inbox, LockKeyhole, X } from 'lucide-react'
import { AnchoredDialog } from './Dialog'
import { addDays, weekday, weekdays, type Task } from './planner'

const shortDate = (date: string) => date.slice(5).replace('-', '/')
const stopLabel = (date: string) => date ? date.slice(2).replaceAll('-', '/') : '任务池'

export type DeferTarget = { task: Task; anchor: HTMLButtonElement }

export function DeferButton({ task, open }: { task: Task; open: (target: DeferTarget) => void }) {
  return <button className="defer-button" aria-haspopup="dialog" aria-label={'推迟 ' + task.title} title="推迟任务"
    onPointerDown={e => e.stopPropagation()}
    onClick={e => { e.stopPropagation(); open({ task, anchor: e.currentTarget }) }}>
    <CalendarClock /><span>推迟</span>
  </button>
}

export function DeferPopover({ target, today, close, save }: {
  target: DeferTarget
  today: string
  close: () => void
  save: (date: string) => void
}) {
  const [date, setDate] = useState('')
  return <AnchoredDialog anchor={target.anchor} className="defer-popover" title="推迟任务" close={close}>
    <form onSubmit={e => { e.preventDefault(); if (date >= today) save(date) }}>
      <header><CalendarClock /><strong>推迟到</strong>
        <small>原定 {shortDate(target.task.date)}</small>
        <button type="button" className="icon" aria-label="关闭" onClick={close}><X /></button>
      </header>
      <div className="defer-presets">
        {['今天', '明天', '后天'].map((label, i) => {
          const day = addDays(today, i)
          return <button key={day} type="button" onClick={() => save(day)}>
            {label}<small>周{weekdays[weekday(day)]} · {shortDate(day)}</small>
          </button>
        })}
      </div>
      <div className="defer-date">
        <input type="date" aria-label="推迟日期" required min={today} max="9999-12-31" value={date}
          onChange={e => setDate(e.target.value)} />
        <button className="primary" disabled={date < today}>确定</button>
      </div>
      <button type="button" className="defer-pool" onClick={() => save('')}><Inbox />收回到任务池</button>
    </form>
  </AnchoredDialog>
}

export function LockedCard({ task, next, mode, tone }: {
  task: Task
  next: Task
  mode: 'day' | 'detail' | 'month'
  tone: string
}) {
  const to = next.date && task.date.slice(0, 4) === next.date.slice(0, 4) ? shortDate(next.date) : stopLabel(next.date)
  const label = task.title + ' · 已推迟至' + (next.date || '任务池')
  return <article className={['card', mode, tone, 'locked-card'].join(' ')}
    data-task={task.id} data-group="0" aria-disabled="true" aria-label={label} title={label}>
    <LockKeyhole />
    <span className="card-title">{task.title}</span>
    {mode !== 'month' && <span className="locked-destination"><CornerDownRight />已推迟至 {to}</span>}
  </article>
}

export function DeferralBadge({ stops }: { stops: string[] }) {
  const label = '推迟记录 · ' + stops.map(stopLabel).join(' → ')
  return <span className="deferred-badge" title={label} aria-label={label}>
    <History /><span>推迟自 {shortDate(stops[0])}</span>
  </span>
}

export function DeferralHistory({ stops }: { stops: string[] }) {
  const [expanded, setExpanded] = useState(false)
  const long = stops.length > 4
  const shown = long && !expanded ? [stops[0], null, ...stops.slice(-2)] : stops
  return <section className="deferral-history" aria-label="推迟记录">
    <strong><History />推迟记录</strong>
    <ol>
      {shown.map((day, i) => <li key={i}>
        {i > 0 && <ArrowRight aria-hidden="true" />}
        {day === null
          ? <button type="button" onClick={() => setExpanded(true)} aria-label="展开全部推迟记录">+{stops.length - 3}</button>
          : <span title={day || '任务池'}>{stopLabel(day)}</span>}
      </li>)}
    </ol>
    {long && expanded && <button type="button" onClick={() => setExpanded(false)} aria-label="收起推迟记录"><ChevronUp /></button>}
  </section>
}
