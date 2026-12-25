import { BoardSwitch } from '../components/BoardSwitch'
import { useEffect, useMemo, useRef, useState } from 'react'
import { CalendarClock, ChevronDown, ChevronRight, GripVertical, Pencil, Plus, Trash2, X } from 'lucide-react'
import {
  compareWindows, dayKind, defaultRules, scheduleDay, scheduleRules, validRules, windowError,
  type DayKind, type ScheduleResult, type ScheduleRules, type TimeWindow,
} from '../domain/autoSchedule'
import { findCategory, type CategoryOption } from '../domain/categories'
import { TimePicker } from '../components/TimePicker'
import { AnchoredDialog } from '../components/Dialog'
import { useSortableList } from '../components/useSortableList'
import { useJsonPreference } from '../storage/preferences'
import { PriorityDot } from '../tasks/Priority'
import { range } from '../domain/timeline'
import { priorityNames, type Category, type Task } from '../domain/model'
import { minutesOf } from '../domain/date'

const kinds = { workday: '工作日', weekend: '休息日' }
const names = { ...priorityNames, normal: '普通' }
type SortItem<T> = { id: T; label: string; tone?: string; priority?: Task['priority'] }

function OrderList<T extends string>({ title, items, draft, edit, save }: {
  title: string
  items: SortItem<T>[]
  draft?: T[]
  edit: (order?: T[]) => void
  save: (order: T[]) => void
}) {
  const label = '修改' + title + '顺序'
  if (!draft) return <section className="schedule-summary">
    <strong>{title}</strong>
    <div>
      {items.map((item, i) => <span key={item.id} className={item.tone}>
        {i > 0 && <ChevronRight aria-hidden="true" />}
        {item.priority ? <PriorityDot priority={item.priority} /> : <i />}
        {item.label}
      </span>)}
    </div>
    <button className="icon" aria-label={label} title={label} onClick={() => edit(items.map(item => item.id))}>
      <Pencil />
    </button>
  </section>

  const rank = new Map(draft.map((id, i) => [id, i]))
  const ordered = [...items].sort((a, b) => (rank.get(a.id) ?? Infinity) - (rank.get(b.id) ?? Infinity))
  return <section className="schedule-order" aria-label={label}>
    <div className="schedule-order-head">
      <strong>{title}</strong><span>拖动调整，越靠上越优先</span>
      <button onClick={() => edit()}>取消</button>
      <button onClick={() => { save(ordered.map(item => item.id)); edit() }}>保存</button>
    </div>
    <OrderEditor title={title} items={ordered} change={edit} />
  </section>
}

function OrderEditor<T extends string>({ title, items, change }: {
  title: string
  items: SortItem<T>[]
  change: (order: T[]) => void
}) {
  const { drag, target, start, onKeyDown } = useSortableList(items, ordered => {
    change(ordered.map(item => item.id))
  }, title)
  return <>
    <div data-zone={title} data-date="" data-end={target && !target.before || undefined}>
      {items.map((item, i) => <button key={item.id} data-sort-id={item.id}
        className={item.tone} aria-label={'移动' + title + ' ' + item.label}
        data-moving={drag?.task.id === item.id || undefined} data-before={target?.before === item.id || undefined}
        onPointerDown={e => {
          if (e.pointerType !== 'touch' || (e.target as Element).closest('svg')) start(e, item)
        }} onKeyDown={e => onKeyDown(e, i)}>
        <GripVertical /><span>{i + 1}</span>
        {item.priority ? <PriorityDot priority={item.priority} /> : <i />}
        <b>{item.label}</b>
      </button>)}
    </div>
    {drag && <div className="ghost" style={{ left: drag.x, top: drag.y }}>{drag.task.label}</div>}
  </>
}

type WindowRow = { id: number; slot: TimeWindow }

function Windows({ slots, categories, change }: {
  slots: TimeWindow[]
  categories: CategoryOption[]
  change: (slots: TimeWindow[]) => void
}) {
  const [expanded, setExpanded] = useState<number>()
  // Identities belong to this editor only. The preference contains plain time
  // windows, including duplicates, and can be replaced by another tab.
  const [saved, setSaved] = useState<WindowRow[]>(() => slots.map((slot, id) => ({ slot, id })))
  const nextId = saved.reduce((max, row) => Math.max(max, row.id + 1), 0)
  const rows = slots.map((slot, index) => {
    const previous = saved[index]
    const same = previous && previous.slot.start === slot.start && previous.slot.end === slot.end
    return { slot, id: same ? previous.id : nextId + index }
  })
  function save(next: WindowRow[]) {
    const sorted = [...next].sort((a, b) => compareWindows(a.slot, b.slot))
    setSaved(sorted)
    change(sorted.map(row => row.slot))
  }
  function patch(id: number, update: Partial<TimeWindow>) {
    save(rows.map(row => row.id === id ? { id, slot: { ...row.slot, ...update } } : row))
  }
  return <>
    {rows.map(({ slot, id }, i) => {
      const error = windowError(slot)
      const all = slot.categories === 'all'
      const selected = categories.filter(c => slot.categories === 'all' || slot.categories.includes(c.id))
      const ids = selected.map(c => c.id)
      const summary = all ? '全部分类' : selected.map(c => c.label).join('、') || '选择分类'
      const label = '时段 ' + (i + 1)
      return <div key={id} className="schedule-window">
        <div className="schedule-range">
          <TimePicker value={slot.start} label={label + ' 开始时间'} onChange={start => patch(id, { start })} />
          <span>–</span>
          <TimePicker value={slot.end} label={label + ' 结束时间'} onChange={end => patch(id, { end })} />
          <button className="schedule-selection" aria-expanded={expanded === id} title={summary}
            aria-label={label + ' 分类 ' + summary} onClick={() => setExpanded(expanded === id ? undefined : id)}>
            <span>{all || !selected.length ? summary : selected.map(c =>
              <span key={c.id} className={c.tone}><i />{c.label}</span>)}</span>
            <ChevronDown />
          </button>
          <button className="icon" aria-label={'删除' + label} onClick={() => {
            save(rows.filter(row => row.id !== id))
            setExpanded(undefined)
          }}><Trash2 /></button>
        </div>
        {expanded === id && <div className="schedule-categories" role="group" aria-label={label + ' 可安排分类'}>
          <button aria-pressed={all} onClick={() => patch(id, { categories: all ? [] : 'all' })}>全部分类</button>
          {categories.map(c => {
            const checked = ids.includes(c.id)
            return <button key={c.id} className={c.tone} aria-pressed={checked} onClick={() => {
              const next = checked ? ids.filter(selectedId => selectedId !== c.id) : [...ids, c.id]
              patch(id, { categories: next.length === categories.length ? 'all' : next })
            }}><i />{c.label}</button>
          })}
        </div>}
        {error && <p role="alert">{error}</p>}
      </div>
    })}
    <button className="schedule-add" onClick={() => {
      const id = nextId + slots.length
      save([...rows, { id, slot: { start: '09:00', end: '11:00', categories: 'all' } }])
      setExpanded(id)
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
  const { value, choose, unsaved } = useJsonPreference('strick-mode.schedule.v1', defaultRules, validRules)
  const rules = useMemo(() => scheduleRules(value, categories), [value, categories])
  const kind = dayKind(date)
  const [tab, setTab] = useState(kind)
  const [anchor, setAnchor] = useState<HTMLButtonElement>()
  const [priorityDraft, setPriorityDraft] = useState<ScheduleRules['priorities']>()
  const [categoryDraft, setCategoryDraft] = useState<Category[]>()
  const editingOrder = !!(priorityDraft || categoryDraft)
  const timer = useRef<number>(undefined)
  useEffect(() => () => window.clearTimeout(timer.current), [])

  function update(patch: Partial<ScheduleRules>) {
    choose({ ...rules, ...patch })
  }
  function close() {
    setAnchor(undefined)
    setPriorityDraft(undefined)
    setCategoryDraft(undefined)
  }
  function run() {
    setAnchor(undefined)
    apply(scheduleDay(active, date, filter, rules))
  }

  const preview = anchor && scheduleDay(active, date, filter, rules)
  const rows = preview ? active.filter(t => preview.starts.has(t.id))
    .map(task => ({ task, start: preview.starts.get(task.id)! }))
    .sort((a, b) => a.start.localeCompare(b.start)) : []
  const scope = findCategory(categories, filter)?.label ?? '全部分类'
  const ordered = rules.categories.map(id => findCategory(categories, id)).filter(c => c !== undefined)
  return <>
    <button className="schedule-trigger" aria-haspopup="dialog" aria-expanded={!!anchor}
      title={rules.pendingOnly ? '单击设置排程，双击安排待定任务' : '单击设置排程，双击重排未完成任务'} onClick={e => {
        const button = e.currentTarget
        window.clearTimeout(timer.current)
        if (e.detail === 2) return run()
        setTab(kind)
        if (!e.detail) setAnchor(button)
        else timer.current = window.setTimeout(() => setAnchor(button), 300)
      }}><CalendarClock />自动排程</button>
    {anchor && preview && <AnchoredDialog anchor={anchor} title="自动排程" className="schedule-panel" preferBelow close={close}>
      <div className="schedule-head">
        <CalendarClock /><strong>自动排程</strong>
        <BoardSwitch checked={rules.pendingOnly} toggle={() => update({ pendingOnly: !rules.pendingOnly })}>
          <i aria-hidden="true" />仅处理待定任务
        </BoardSwitch>
        <button className="primary" disabled={!rows.length || editingOrder} onClick={run}>确认排程</button>
        <button className="icon" aria-label="关闭" onClick={close}><X /></button>
      </div>
      <div className="schedule-body" data-scroll>
        <div className="schedule-status">
          <span>{date.slice(5).replace('-', '/')} · {kinds[kind]} · {scope}</span>
          {rows.length > 0 ? <details>
            <summary>可安排 {rows.length} 项
              {preview.remaining > 0 && '，' + preview.remaining + ' 项待定'}
              {preview.unchanged > 0 && '，' + preview.unchanged + ' 项保留原时间'}
              <ChevronDown />
            </summary>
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
          <strong>排序规则</strong>
        </div>
        <div className="schedule-lists">
          <OrderList title="优先级" items={rules.priorities.map(id => ({
            id, label: names[id], priority: id === 'normal' ? undefined : id,
          }))}
            draft={priorityDraft} edit={setPriorityDraft} save={priorities => update({ priorities })} />
          <OrderList title="分类" items={ordered}
            draft={categoryDraft} edit={setCategoryDraft} save={categories => update({ categories })} />
        </div>
      </div>
      <div className="schedule-foot">{unsaved ? <p role="alert">设置未能保存到浏览器。</p>
        : editingOrder ? '请先保存或取消顺序调整，再确认排程' : '开关和时段自动保存 · 双击「自动排程」直接执行'}</div>
    </AnchoredDialog>}
  </>
}
