import { DatePicker } from './components/DatePicker'
import { useLayoutEffect, useRef, useState } from 'react'
import { ArrowRight, CalendarClock, ChevronUp, CornerDownRight, History, Inbox, LockKeyhole, X } from 'lucide-react'
import { PriorityDot } from './Priority'
import { AnchoredDialog } from './Dialog'
import type { CategoryOption } from './categories'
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
        <PriorityDot priority={target.task.priority} />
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
        <DatePicker label="推迟日期" min={today} value={date} onChange={setDate} />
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

export function DeferralBadge({ stops }: { stops: Task[] }) {
  const label = '推迟记录 · ' + stops.map(t => stopLabel(t.date)).join(' → ')
  return <span className="deferred-badge" title={label} aria-label={label}>
    <History /><span>推迟自 {shortDate(stops[0].date)}</span>
  </span>
}

export function DeferralHistory({ stops, categories, label = '推迟记录' }: {
  stops: Task[]
  categories: CategoryOption[]
  label?: string
}) {
  const [expanded, setExpanded] = useState(false)
  const [preview, setPreview] = useState<DeferTarget>()
  const panel = useRef<HTMLDivElement>(null)
  const category = categories.find(c => c.id === preview?.task.category)
  const long = stops.length > 4
  const shown = long && !expanded ? [stops[0], null, ...stops.slice(-2)] : stops

  useLayoutEffect(() => {
    if (!preview) return
    const box = panel.current!
    const anchor = preview.anchor.getBoundingClientRect()
    // The history list and the editor both scroll. Use the top layer to avoid clipping.
    box.showPopover()
    const { width, height } = box.getBoundingClientRect()
    const center = anchor.left + anchor.width / 2
    const left = Math.max(8, Math.min(center - width / 2, innerWidth - width - 8))
    const below = anchor.top < height + 18 && innerHeight - anchor.bottom > anchor.top
    box.classList.toggle('below', below)
    box.style.left = left + 'px'
    box.style.top = (below ? anchor.bottom + 10 : anchor.top - height - 10) + 'px'
    box.style.setProperty('--arrow-x', center - left + 'px')

    const dismiss = () => setPreview(undefined)
    function escape(event: KeyboardEvent) {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation()
      dismiss()
    }
    window.addEventListener('keydown', escape, true)
    window.addEventListener('scroll', dismiss, true)
    window.addEventListener('resize', dismiss)
    return () => {
      window.removeEventListener('keydown', escape, true)
      window.removeEventListener('scroll', dismiss, true)
      window.removeEventListener('resize', dismiss)
      box.hidePopover()
    }
  }, [preview])

  return <section className="deferral-history" aria-label="推迟记录">
    <strong><History />{label}</strong>
    <ol>
      {shown.map((task, i) => <li key={task?.id ?? 'expand'}>
        {i > 0 && <ArrowRight aria-hidden="true" />}
        {task === null
          ? <button type="button" onClick={() => setExpanded(true)} aria-label="展开全部推迟记录">+{stops.length - 3}</button>
          : <button type="button" className="history-stop" aria-label={task.date || '任务池'}
              aria-describedby={preview?.task.id === task.id ? 'history-preview' : undefined}
              onPointerEnter={e => { if (e.pointerType === 'mouse') setPreview({ task, anchor: e.currentTarget }) }}
              onPointerLeave={() => setPreview(undefined)}
              onFocus={e => { if (e.currentTarget.matches(':focus-visible')) setPreview({ task, anchor: e.currentTarget }) }}
              onBlur={() => setPreview(undefined)}
              onClick={e => setPreview({ task, anchor: e.currentTarget })}>{stopLabel(task.date)}</button>}
      </li>)}
    </ol>
    {long && expanded && <button type="button" onClick={() => setExpanded(false)} aria-label="收起推迟记录"><ChevronUp /></button>}
    {preview && <div ref={panel} id="history-preview" role="tooltip" popover="manual">
      <b>{preview.task.title}</b>
      {category && <span className={category.tone}><i />{category.label}<PriorityDot priority={preview.task.priority} /></span>}
    </div>}
  </section>
}
