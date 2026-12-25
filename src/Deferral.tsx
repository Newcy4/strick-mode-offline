import { DatePicker } from './components/DatePicker'
import { useLayoutEffect, useRef, useState } from 'react'
import { ArrowRight, CalendarClock, ChevronUp, CornerDownRight, History, Inbox, LockKeyhole, X } from 'lucide-react'
import { PriorityDot } from './Priority'
import { AnchoredDialog } from './Dialog'
import { findCategory, type CategoryOption } from './categories'
import { isOverdue, reasonLimit, type PlanChange } from './planner'
import type { Task } from './domain/model'
import { addDays, weekday, weekdays } from './domain/date'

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

export function operationTime(at: number) {
  return new Date(at).toLocaleString('zh-CN', { dateStyle: 'short', timeStyle: 'short', hour12: false })
}

export function DeferPopover({ target, today, close, save, draftDate }: {
  target: DeferTarget
  today: string
  close: () => void
  save: (change: PlanChange) => void
  draftDate?: string
}) {
  const { task, anchor } = target
  const allowCancel = draftDate !== undefined
  const overdue = isOverdue(task, today)
  const min = overdue ? today : addDays(task.date || today, 1)
  const validTarget = (day: string) => day >= min || (!day && !!task.date)
  const [date, setDate] = useState(draftDate !== undefined && validTarget(draftDate) ? draftDate : min)
  const [reason, setReason] = useState('')
  const [cancel, setCancel] = useState(false)
  const title = allowCancel ? '计划有变' : '推迟任务'
  const choices = overdue ? ['今天', '明天', '后天'] : ['顺延 1 天', '顺延 2 天']
  const valid = cancel || validTarget(date)
  return <AnchoredDialog anchor={anchor} className="defer-popover" title={title} close={close}>
    <form onSubmit={e => {
      e.preventDefault()
      if (valid) save(cancel ? { kind: 'cancel', reason } : { kind: 'defer', date, reason })
    }}>
      <header><CalendarClock /><strong>{title}</strong>
        <PriorityDot priority={task.priority} />
        <small>{task.date ? '原定 ' + shortDate(task.date) : '任务池'}</small>
        <button type="button" className="icon" aria-label="关闭" onClick={close}><X /></button>
      </header>
      {allowCancel && <div className="plan-actions" role="group" aria-label="变更方式">
        <label><input type="checkbox" checked={!cancel} onChange={() => setCancel(false)} />推迟</label>
        <label><input type="checkbox" checked={cancel} onChange={() => setCancel(true)} />取消</label>
      </div>}
      {cancel ? <p className="cancel-tip">任务将保留在原处并锁定。删除取消记录即可恢复。</p> : <>
        <div className="defer-presets">
          {choices.map((label, i) => {
            const day = addDays(min, i)
            return <button key={day} type="button" aria-pressed={date === day} onClick={() => setDate(day)}>
              {label}<small>周{weekdays[weekday(day)]} · {shortDate(day)}</small>
            </button>
          })}
        </div>
        <div className="defer-date">
          <DatePicker label="推迟日期" min={min} value={date} onChange={setDate} />
          {task.date && <button type="button" className="defer-pool" aria-pressed={!date} onClick={() => setDate('')}>
            <Inbox />收回到任务池
          </button>}
        </div>
      </>}
      <textarea aria-label="原因" placeholder={cancel ? '取消原因（选填）' : '推迟原因（选填）'}
        rows={2} maxLength={reasonLimit} value={reason} onChange={e => setReason(e.target.value)} />
      <footer>
        <button type="button" className="quiet" onClick={close}>返回</button>
        <button className="primary" disabled={!valid}>{cancel ? '确认取消' : date ? '确认推迟' : '确认收回'}</button>
      </footer>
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
    <History /><span>推迟自 {(stops[0].date ? shortDate(stops[0].date) : '任务池')}</span>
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
  const category = findCategory(categories, preview?.task.category)
  // Each date previews its outgoing change. The last date shows how it got here.
  const index = preview ? stops.findIndex(t => t.id === preview.task.id) : -1
  const from = Math.min(index, stops.length - 2)
  const record = from >= 0 ? stops[from + 1].deferral : undefined
  const long = stops.length > 4
  const shown = long && !expanded ? [stops[0], null, ...stops.slice(-2)] : stops

  useLayoutEffect(() => {
    if (!preview) return
    const box = panel.current!
    const anchor = preview.anchor.getBoundingClientRect()
    // The history list and the editor both scroll. Use the top layer to avoid clipping.
    box.showPopover()
    const space = Math.max(anchor.top, innerHeight - anchor.bottom)
    box.style.setProperty('--preview-height', Math.max(60, space - 42) + 'px')
    const { width, height } = box.getBoundingClientRect()
    const center = anchor.left + anchor.width / 2
    const left = Math.max(8, Math.min(center - width / 2, innerWidth - width - 8))
    const below = anchor.top < height + 18 && innerHeight - anchor.bottom > anchor.top
    box.classList.toggle('below', below)
    box.style.left = left + 'px'
    box.style.top = (below ? anchor.bottom + 10 : anchor.top - height - 10) + 'px'
    box.style.setProperty('--arrow-x', center - left + 'px')

    function dismiss(event?: Event) {
      if (event?.target instanceof Node && box.contains(event.target)) return
      setPreview(undefined)
    }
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
              onPointerLeave={e => { if (!(e.relatedTarget instanceof Node && panel.current?.contains(e.relatedTarget))) setPreview(undefined) }}
              onFocus={e => { if (e.currentTarget.matches(':focus-visible')) setPreview({ task, anchor: e.currentTarget }) }}
              onBlur={() => setPreview(undefined)}
              onClick={e => setPreview({ task, anchor: e.currentTarget })}>{stopLabel(task.date)}</button>}
      </li>)}
    </ol>
    {long && expanded && <button type="button" onClick={() => setExpanded(false)} aria-label="收起推迟记录"><ChevronUp /></button>}
    {preview && <div ref={panel} id="history-preview" role="tooltip" popover="manual"
      onPointerLeave={e => { if (e.pointerType === 'mouse') setPreview(undefined) }}>
      <div className="history-content">
        <b>{preview.task.title}</b>
        {category && <span className={category.tone}><i />{category.label}<PriorityDot priority={preview.task.priority} /></span>}
        {record && <div className="history-change">
          <strong>{stopLabel(stops[from].date)} → {stopLabel(stops[from + 1].date)}</strong>
          {index === from && record.reason && <p>原因 · {record.reason}</p>}
          <time>{operationTime(record.at)}</time>
        </div>}
      </div>
    </div>}
  </section>
}
