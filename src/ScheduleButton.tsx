import { useEffect, useRef, useState } from 'react'
import { CalendarClock, ChevronDown, GripVertical, Plus, Trash2, X } from 'lucide-react'
import {
  dayKind, defaultRules, scheduleDay, scheduleRules, validRules, windowError,
  type DayKind, type ScheduleResult, type ScheduleRules, type TimeWindow,
} from './autoSchedule'
import type { Category, CategoryOption } from './categories'
import { TimePicker } from './components/TimePicker'
import { AnchoredDialog } from './Dialog'
import { useDrag } from './drag'
import { priorityNames, type Task } from './planner'
import { usePreference } from './preferences'
import { PriorityDot } from './Priority'
import { minutesOf, range } from './timeline'

const kinds = { workday: '工作日', weekend: '休息日' }
const names = { ...priorityNames, normal: '普通' }
type SortItem<T> = { id: T; label: string; tone?: string; priority?: Task['priority'] }

function OrderList<T extends string>({ title, items, change }: {
  title: string
  items: SortItem<T>[]
  change: (order: T[]) => void
}) {
  function move(id: T, index: number) {
    if (index < 0 || index >= items.length || items[index].id === id) return
    const ids = items.map(item => item.id).filter(value => value !== id)
    ids.splice(index, 0, id)
    change(ids)
  }
  const { drag, start } = useDrag<SortItem<T>>((item, { zone, before }) => {
    if (zone !== title) return
    const rest = items.filter(i => i.id !== item.id)
    move(item.id, before ? rest.findIndex(i => i.id === before) : rest.length)
  })
  const target = drag?.target?.zone === title ? drag.target : undefined
  return <section className="schedule-order">
    <strong>{title}</strong>
    <div data-zone={title} data-date="" data-end={target && !target.before || undefined}>
      {items.map((item, i) => <button key={item.id} data-sort-id={item.id}
        className={item.tone} aria-label={'移动' + title + ' ' + item.label}
        data-moving={drag?.task.id === item.id || undefined} data-before={target?.before === item.id || undefined}
        onPointerDown={e => {
          if (e.pointerType !== 'touch' || (e.target as Element).closest('svg')) start(e, item)
        }} onKeyDown={e => {
          if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
          e.preventDefault()
          move(item.id, i + (e.key === 'ArrowUp' ? -1 : 1))
        }}>
        <GripVertical /><span>{i + 1}</span>
        {item.priority ? <PriorityDot priority={item.priority} /> : <i />}
        <b>{item.label}</b>
      </button>)}
    </div>
    {drag && <div className="ghost" style={{ left: drag.x, top: drag.y }}>{drag.task.label}</div>}
  </section>
}

function Windows({ slots, categories, change }: {
  slots: TimeWindow[]
  categories: CategoryOption[]
  change: (slots: TimeWindow[]) => void
}) {
  const [expanded, setExpanded] = useState<number>()
  function patch(index: number, update: Partial<TimeWindow>) {
    change(slots.map((slot, i) => index === i ? { ...slot, ...update } : slot))
  }
  return <>
    {slots.map((slot, i) => {
      const error = windowError(slot)
      const all = slot.categories === 'all'
      const selected = categories.filter(c => slot.categories === 'all' || slot.categories.includes(c.id))
      const ids = selected.map(c => c.id)
      const summary = all ? '全部分类' : selected.map(c => c.label).join('、') || '选择分类'
      const label = '时段 ' + (i + 1)
      return <div key={i} className="schedule-window">
        <div className="schedule-range">
          <TimePicker value={slot.start} label={label + ' 开始时间'} onChange={start => patch(i, { start })} />
          <span>–</span>
          <TimePicker value={slot.end} label={label + ' 结束时间'} onChange={end => patch(i, { end })} />
          <button className="schedule-selection" aria-expanded={expanded === i} title={summary}
            aria-label={label + ' 分类 ' + summary} onClick={() => setExpanded(expanded === i ? undefined : i)}>
            <span>{summary}</span><ChevronDown />
          </button>
          <button className="icon" aria-label={'删除' + label} onClick={() => {
            change(slots.filter((_, index) => index !== i))
            setExpanded(undefined)
          }}><Trash2 /></button>
        </div>
        {expanded === i && <div className="schedule-categories" role="group" aria-label={label + ' 可安排分类'}>
          <button aria-pressed={all} onClick={() => patch(i, { categories: all ? [] : 'all' })}>全部分类</button>
          {categories.map(c => {
            const checked = ids.includes(c.id)
            return <button key={c.id} className={c.tone} aria-pressed={checked} onClick={() => {
              const next = checked ? ids.filter(id => id !== c.id) : [...ids, c.id]
              patch(i, { categories: next.length === categories.length ? 'all' : next })
            }}><i />{c.label}</button>
          })}
        </div>}
        {error && <p role="alert">{error}</p>}
      </div>
    })}
    <button className="schedule-add" onClick={() => {
      change([...slots, { start: '09:00', end: '11:00', categories: 'all' }])
      setExpanded(slots.length)
    }}><Plus />添加时段</button>
  </>
}

export type ScheduleProps = {
  active: Task[]
  categories: CategoryOption[]
  filter: Category | 'all'
  apply: (result: ScheduleResult) => void
}

export function ScheduleButton({ date, active, categories, filter, apply }: ScheduleProps & { date: string }) {
  const { value, choose, unsaved } = usePreference('strick-mode.schedule.v1', JSON.stringify(defaultRules), validRules)
  const rules = scheduleRules(value, categories)
  const kind = dayKind(date)
  const [tab, setTab] = useState(kind)
  const [anchor, setAnchor] = useState<HTMLButtonElement>()
  const timer = useRef<number>(undefined)
  useEffect(() => () => window.clearTimeout(timer.current), [])

  function update(patch: Partial<ScheduleRules>) {
    choose(JSON.stringify({ ...rules, ...patch }))
  }
  function run() {
    setAnchor(undefined)
    apply(scheduleDay(active, date, filter, rules))
  }

  const preview = anchor && scheduleDay(active, date, filter, rules)
  const rows = preview ? active.filter(t => preview.starts.has(t.id))
    .map(task => ({ task, start: preview.starts.get(task.id)! }))
    .sort((a, b) => a.start.localeCompare(b.start)) : []
  const scope = categories.find(c => c.id === filter)?.label ?? '全部分类'
  const ordered = rules.categories.map(id => categories.find(c => c.id === id)!)
  return <>
    <button className="schedule-trigger" aria-haspopup="dialog" aria-expanded={!!anchor}
      title="单击设置排程，双击直接排程" onClick={e => {
        const button = e.currentTarget
        window.clearTimeout(timer.current)
        if (e.detail === 2) return run()
        setTab(kind)
        if (!e.detail) setAnchor(button)
        else timer.current = window.setTimeout(() => setAnchor(button), 300)
      }}><CalendarClock />自动排程</button>
    {anchor && preview && <AnchoredDialog anchor={anchor} title="自动排程" className="schedule-panel" preferBelow
      close={() => setAnchor(undefined)}>
      <div className="schedule-head">
        <CalendarClock /><strong>自动排程</strong>
        <button className="primary" disabled={!rows.length} onClick={run}>确认排程</button>
        <button className="icon" aria-label="关闭" onClick={() => setAnchor(undefined)}><X /></button>
      </div>
      <div className="schedule-body" data-scroll>
        <div className="schedule-status">
          <span>{date.slice(5).replace('-', '/')} · {kinds[kind]} · {scope}</span>
          {rows.length > 0 ? <details>
            <summary>可安排 {rows.length} 项{preview.remaining > 0 && '，剩余 ' + preview.remaining + ' 项待定'}<ChevronDown /></summary>
            {rows.map(({ task, start }) => <div key={task.id}>
              <time>{range(minutesOf(start), task.minutes)}</time><span>{task.title}</span>
            </div>)}
          </details> : <p>{preview.message}</p>}
        </div>
        <div className="schedule-tabs">
          <strong>可用时段</strong>
          <div>{(Object.keys(kinds) as DayKind[]).map(key =>
            <button key={key} aria-pressed={tab === key} onClick={() => setTab(key)}>{kinds[key]}</button>)}</div>
        </div>
        <Windows key={tab} slots={rules[tab]} categories={ordered} change={slots => update({ [tab]: slots })} />
        <div className="schedule-sort">
          <strong>排序规则</strong><span>拖动调整，越靠上越优先</span>
        </div>
        <div className="schedule-lists">
          <OrderList title="① 优先级" items={rules.priorities.map(id => ({
            id, label: names[id], priority: id === 'normal' ? undefined : id,
          }))}
            change={priorities => update({ priorities })} />
          <OrderList title="② 分类" items={ordered} change={categories => update({ categories })} />
        </div>
        <p>优先级相同时按分类，再按待定顺序。只排有预计用时的未完成任务，避开已有安排。</p>
        <p>今天预留 5 分钟，按整 10 分钟开始。当天放不下时，最多超出时段 10 分钟。</p>
      </div>
      <div className="schedule-foot">{unsaved ? <p role="alert">设置未能保存到浏览器。</p>
        : '设置自动保存 · 双击「自动排程」可直接执行'}</div>
    </AnchoredDialog>}
  </>
}
