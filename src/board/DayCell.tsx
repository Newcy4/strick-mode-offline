import type { ReactNode } from 'react'
import { Dialog } from '../components/Dialog'
import type { View } from '../domain/planner'
import { ArrowUpRight, Plus } from 'lucide-react'
import { dayNumber, monthNumber, weekday, weekdays } from '../domain/date'
import type { Task } from '../domain/model'

type DayContent = {
  date: string
  tasks: Task[]
  add: (date: string) => void
  zone: (name: string, date: string) => { 'data-zone': string; 'data-date': string; 'data-over'?: boolean }
  line: (name: string) => ReactNode
  card: (task: Task, mode: 'day' | 'month' | 'detail') => ReactNode
}

type Props = DayContent & {
  cursor: string
  today: string
  weekly: boolean
  split: boolean
  outside: boolean
  shadeIndex?: number
  open: (date: string) => void
}

export function DayCell({ date, cursor, today, weekly, split, outside, shadeIndex, tasks, add, open, zone, line, card }: Props) {
  const name = (weekly ? 'day' : 'month') + date
  const shown = weekly ? tasks : tasks.slice(0, 3)
  return <section {...zone(name, date)} className={'day-cell' + (today === date ? ' today' : '') + (outside ? ' outside' : '')}
    onClick={e => { if (!weekly && e.target === e.currentTarget) add(date) }}>
    <header>
      <button className="day-date" onClick={() => open(date)} aria-pressed={split ? date === cursor : undefined}
        title={split ? '在左侧查看当天安排' : '查看当天安排'}>
        {weekly && <span>周{weekdays[weekday(date)]}</span>}
        <b>{weekly && monthNumber(date) !== monthNumber(cursor) ? monthNumber(date) + '/' : ''}{dayNumber(date)}</b>
      </button>
      <button className="icon plus" aria-label={date + ' 新建任务'} onClick={() => add(date)}><Plus /></button>
    </header>
    {shown.map(t => card(t, weekly ? 'day' : 'month'))}
    {line(name)}
    {weekly && <button className="add-here" onClick={() => add(date)}><Plus />添加任务</button>}
    {shadeIndex !== undefined && <div className="past-day-shade" aria-hidden="true"
      style={{ animationDelay: 90 + shadeIndex * 220 + 'ms' }} />}
    {!weekly && tasks.length > shown.length && <button className="more" onClick={() => open(date)}>+{tasks.length - shown.length} 项</button>}
  </section>
}

type DetailProps = DayContent & {
  view: View
  ghost: ReactNode
  close: () => void
  open: (view: 'day' | 'week') => void
}

export function DayDetail({ date, tasks, view, ghost, add, zone, line, card, close, open }: DetailProps) {
  return <Dialog title={monthNumber(date) + '月' + dayNumber(date) + '日 周' + weekdays[weekday(date)]} close={close}>
    <div className="detail-list" {...zone('detail' + date, date)} data-scroll>
      {tasks.map(t => card(t, 'detail'))}
      {line('detail' + date)}
      <button className="add-here" onClick={() => add(date)}><Plus />添加任务</button>
      {ghost}
    </div>
    {view !== 'day' && <button className="goto" onClick={() => open('day')}>在日视图打开 <ArrowUpRight /></button>}
    {view !== 'week' && <button className="goto" onClick={() => open('week')}>在周视图打开 <ArrowUpRight /></button>}
  </Dialog>
}
