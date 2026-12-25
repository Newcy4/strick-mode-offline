import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent } from 'react'
import { Clock3, Crosshair, GripVertical, History, LockKeyhole, Maximize, Minimize, Minus, Plus } from 'lucide-react'
import type { CategoryOption } from '../domain/categories'
import { DeferButton, type DeferTarget } from '../tasks/Deferral'
import { minuteAt, type useTaskDrag } from './useTaskDrag'
import { prioritySurface } from '../tasks/Priority'
import { ScheduleButton, type ScheduleProps } from './ScheduleButton'
import { TaskTick, TimeButton, timeDescription, type TimeTarget } from '../tasks/TaskTime'
import { type Gesture, layout, planAt, range, slot, step, timelineTime } from '../domain/timeline'
import { priorityNames, type Task } from '../domain/model'
import { clock, dayMinutes, duration, minutesOf } from '../domain/date'

type DayProps = ReturnType<typeof useTaskDrag> & {
  date: string
  today: string
  tasks: Task[]
  schedule: ScheduleProps
  draft: Task
  nextById: Map<string, Task>
  categoryFor: (category: Task['category']) => CategoryOption
  edit: (task: Task) => void
  toggle: (task: Task) => void
  record: (target: TimeTarget) => void
  defer: (target: DeferTarget) => void
  overUntimed: boolean
  blocked: boolean
}

const hours = Array.from({ length: dayMinutes / 60 + 1 }, (_, i) => i * 60)
const baseHour = 96 // Pixels per hour at 100%.
const zoomLevels = [25, 50, 75, 100, 125, 150]
const position = (minute: number) => minute / dayMinutes * 100 + '%'
function nowMinute() {
  const now = new Date()
  return now.getHours() * 60 + now.getMinutes()
}

function blockStyle(start: number, minutes: number) {
  const height = Math.min(minutes, dayMinutes - start)
  return { top: position(start), height: position(height) }
}

export function DayView({ date, today, tasks, schedule, draft, nextById, categoryFor, edit, toggle, record, defer,
  start, drag, overUntimed, blocked }: DayProps) {
  const scroll = useRef<HTMLDivElement>(null)
  const grid = useRef<HTMLDivElement>(null)
  const lockedPress = useRef<{ x: number; y: number } | null>(null)
  const focusMinute = useRef<number | undefined>(undefined)
  const [zoom, setZoom] = useState<number | 'fit'>(100)
  const [fitHour, setFitHour] = useState(0)
  const overview = zoom === 'fit'
  const hour = overview ? fitHour : baseHour * zoom / 100
  const levels = ['fit' as const, ...zoomLevels.filter(level => baseHour * level / 100 > fitHour)]
  const index = levels.indexOf(zoom)
  const larger = levels[index + 1]
  const smaller = levels[index - 1]
  const labelInterval = [1, 2, 3, 4, 6, 12].find(n => n * hour >= 18) ?? 24
  const fitLabel = overview ? '恢复 100% 缩放' : '查看全天（00:00 – 24:00）'
  const [now, setNow] = useState(nowMinute)
  const [hover, setHover] = useState<number>()
  const current = date === today
  const { waiting, events, planned, actual } = useMemo(() => {
    const waiting = tasks.filter(t => !timelineTime(t) || t.cancellation || nextById.has(t.id))
    const events = layout(tasks.filter(t => !t.cancellation && !nextById.has(t.id)))
    const planned = events.reduce((sum, e) => sum + (e.isActual ? 0 : e.minutes), 0)
    const actual = events.reduce((sum, e) => sum + (e.isActual ? e.minutes : 0), 0)
    return { waiting, events, planned, actual }
  }, [tasks, nextById])
  const preview = drag && !blocked && drag.target?.minute !== undefined
    ? planAt(drag.task, drag.target.minute, drag.gesture) : undefined
  const from = preview && minutesOf(preview.plannedStart)
  let guide = drag ? undefined : hover
  if (preview && from !== undefined) {
    guide = drag?.gesture?.kind === 'resize' ? Math.min(dayMinutes, from + preview.minutes) : from
  }
  const labelGap = Math.max(step, 60 * 20 / hour)
  const showNow = current && (guide === undefined || Math.abs(now - guide) >= step)
  const showNowLabel = showNow && (guide === undefined || Math.abs(now - guide) >= labelGap) &&
    (!overview || Math.min(now, dayMinutes - now) >= labelGap)

  function reveal(minute: number, center = false) {
    const el = scroll.current!
    const height = grid.current!.getBoundingClientRect().height
    const padding = parseFloat(getComputedStyle(el).paddingTop)
    el.scrollTop = minute / dayMinutes * height - (center ? el.clientHeight / 2 - padding : 0)
  }
  const applySchedule: ScheduleProps['apply'] = result => {
    schedule.apply(result)
    if (!result.starts.size || overview) return
    const first = Math.min(...Array.from(result.starts.values(), minutesOf))
    const rect = scroll.current!.getBoundingClientRect()
    if (first < minuteAt(grid.current!, rect.top) || first >= minuteAt(grid.current!, rect.bottom)) reveal(first - 30)
  }
  function changeZoom(next: number | 'fit') {
    // Keep the same time in focus, including when returning from the full day.
    if (!overview) {
      const rect = scroll.current!.getBoundingClientRect()
      focusMinute.current = minuteAt(grid.current!, rect.top + rect.height / 2)
    }
    setHover(undefined)
    setZoom(next)
  }
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      const fit = entry.contentRect.height / 24
      setFitHour(fit)
      setZoom(level => level !== 'fit' && baseHour * level / 100 <= fit ? 'fit' : level)
    })
    observer.observe(scroll.current!)
    return () => observer.disconnect()
  }, [])
  useLayoutEffect(() => {
    if (zoom !== 'fit' && focusMinute.current !== undefined) reveal(focusMinute.current, true)
  }, [zoom])
  useLayoutEffect(() => {
    // Only position the viewport on entry. Dropping or filtering must not jump it.
    const first = events[0]?.start
    focusMinute.current = first ?? (current && now >= 420 ? now : 420)
    if (first !== undefined) reveal(first - 45)
    else if (current && now >= 420) reveal(now, true)
    else reveal(420)
    setHover(undefined)
  }, [date])
  useEffect(() => {
    const timer = setInterval(() => setNow(nowMinute()), 15000)
    return () => clearInterval(timer)
  }, [])

  function begin(e: PointerEvent<HTMLElement>, task: Task, kind: Gesture['kind']) {
    e.stopPropagation()
    setHover(undefined)
    start(e, task, { kind, origin: minuteAt(grid.current!, e.clientY) })
  }
  function actions(task: Task) {
    return <>
      {task.previousId && <History className="day-history" aria-label="已推迟" />}
      <DeferButton task={task} today={today} open={defer} />
      <TimeButton task={task} record={record} />
      {task.priority && <span className="priority-dot" title={priorityNames[task.priority]} aria-hidden="true" />}
      <TaskTick task={task} toggle={toggle} record={record} />
    </>
  }
  function appearance(task: Task) {
    const { tone, label } = categoryFor(task.category)
    return {
      'data-task': task.id,
      className: [tone, task.done && 'done', drag?.task.id === task.id && 'source'].filter(Boolean).join(' '),
      title: [task.title + ' · ' + label, task.priority && priorityNames[task.priority], timeDescription(task), task.notes].filter(Boolean).join('\n'),
      onClick: (e: MouseEvent) => { e.stopPropagation(); edit(task) },
    }
  }

  return <section className="daily" aria-label="日视图"
    onPointerDownCapture={e => {
      lockedPress.current = (e.target as Element).closest('article.done') ? { x: e.clientX, y: e.clientY } : null
    }}
    onClickCapture={e => {
      // Releasing a locked card over empty grid space can generate a click on the grid.
      const press = lockedPress.current
      if (press && e.detail && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 5) e.stopPropagation()
    }}>
    <div className="day-rack" data-zone="untimed" data-date={date} data-over={overUntimed || undefined}>
      <strong><Clock3 />待定时间</strong>
      <div className="day-chips" data-scroll>
        {waiting.map(task => {
          const next = nextById.get(task.id)
          if (task.cancellation) return <button key={task.id} className="day-locked cancelled-card" onClick={() => edit(task)}>
            <LockKeyhole /><span className="day-name">{task.title}</span>已取消
          </button>
          if (next) return <span className="day-locked" key={task.id}>
            <LockKeyhole />{task.title} · 已推迟至 {next.date || '任务池'}
          </span>
          return <article key={task.id} {...appearance(task)} {...prioritySurface(task.priority)} onPointerDown={task.done ? undefined : e => start(e, task)}>
            {!task.done && <GripVertical />}
            <button className="day-name" aria-description={task.priority && priorityNames[task.priority]}>{task.title}</button>
            {!!task.minutes && <small>{task.minutes} 分</small>}
            {actions(task)}
          </article>
        })}
        {!waiting.length && <span>拖到这里取消预计开始时间</span>}
      </div>
      <button className="icon" aria-label="添加待定时间任务" onClick={() => edit(draft)}><Plus /></button>
    </div>
    <header className="day-heading">
      {preview && from !== undefined ? <>
        <strong>{range(from, preview.minutes)}</strong><span>{duration(preview.minutes)}</span>
      </> : <>
        <strong>已排 {events.length} 项</strong>
        {!!(planned || actual) && <span>{[planned && '预计 ' + duration(planned), actual && '实际 ' + duration(actual)].filter(Boolean).join(' · ')}</span>}
        {!events.length && <span>拖入任务或点空白处新建</span>}
        <ScheduleButton key={date} date={date} {...schedule} apply={applySchedule} />
        {current && <button onClick={() => reveal(now, true)}><Crosshair />现在</button>}
      </>}
    </header>
    <div className="day-timeline">
      <div ref={scroll} className="day-scroll" data-scroll onScroll={() => setHover(undefined)}>
        <div className="time-grid" data-preview={!!preview || undefined} ref={grid} data-zone="timeline" data-date={date}
          style={{ '--hour': hour + 'px', height: overview ? '100%' : undefined } as CSSProperties}
          data-compact={hour < 40 || undefined}
          onPointerDown={e => { if (e.target === e.currentTarget) begin(e, draft, 'create') }}
          onPointerMove={e => {
            if (!drag && e.pointerType === 'mouse') {
              setHover(e.target === e.currentTarget ? slot(minuteAt(e.currentTarget, e.clientY)) : undefined)
            }
          }}
          onPointerLeave={() => setHover(undefined)}
          onClick={e => {
            if (e.target !== e.currentTarget) return
            setHover(undefined)
            edit({ ...draft, ...planAt(draft, minuteAt(e.currentTarget, e.clientY)) })
          }}>
          {hours.map(minute => <div key={minute} className="day-hour" style={{ top: position(minute) }}>
            {minute % (labelInterval * 60) === 0 && (!showNowLabel || Math.abs(now - minute) >= labelGap) &&
              <time>{clock(minute)}</time>}
          </div>)}
          <div className="day-events">
            {events.map(({ task, start: minute, end, minutes, isActual, column, columns }) => <article key={task.id} {...appearance(task)}
              style={{ ...blockStyle(minute, end - minute), left: column / columns * 100 + '%', width: 100 / columns + '%' }}
              onPointerDown={task.done ? undefined : e => begin(e, task, 'move')}>
              <div className="day-event" {...prioritySurface(task.priority)}>
                <button className="day-name" aria-description={task.priority && priorityNames[task.priority]}>{task.title}</button>
                <time>{isActual && '实际 '}{range(minute, minutes)}</time>
                <small>{categoryFor(task.category).label}</small>
                {actions(task)}
                {!task.done && <span className="day-resize" title="拖动调整预计用时" aria-hidden="true"
                  onPointerDown={e => begin(e, task, 'resize')} onClick={e => e.stopPropagation()} />}
              </div>
            </article>)}
          </div>
          {showNow && <div className="day-now" style={{ top: position(now) }}>{showNowLabel && <time>{clock(now)}</time>}</div>}
          {preview && from !== undefined && drag && <div className={'day-preview ' + categoryFor(drag.task.category).tone}
            data-priority={drag.task.priority} style={blockStyle(from, Math.max(step, preview.minutes))}>
            <strong>{drag.task.title || '新建任务'}</strong>
            <span>{range(from, preview.minutes)}</span>
          </div>}
          {guide !== undefined && <div className="day-guide" style={{ top: position(guide) }}><time>{clock(guide)}</time></div>}
        </div>
      </div>
      <div className="day-zoom" role="group" aria-label="时间轴缩放">
        <button aria-label="放大时间轴" title="放大时间轴" disabled={!larger} onClick={() => larger && changeZoom(larger)}><Plus /></button>
        <output aria-label="缩放比例">{overview ? '全天' : zoom + '%'}</output>
        <button aria-label="缩小时间轴" title="缩小时间轴" disabled={overview} onClick={() => changeZoom(smaller)}><Minus /></button>
      </div>
      <button className="day-fit" aria-label={fitLabel} title={fitLabel} onClick={() => changeZoom(overview ? 100 : 'fit')}>
        {overview ? <Minimize /> : <Maximize />}
      </button>
    </div>
  </section>
}
