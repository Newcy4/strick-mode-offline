import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Check, Clock3, Timer, X } from 'lucide-react'
import { blockReleaseClick } from './drag'
import { dateKey, duration, elapsed, taskMinutes, type ActualTime, type Task } from './planner'

export type TimeTarget = { task: Task; anchor: HTMLButtonElement }
type TimeProps = { task: Task; record: (target: TimeTarget) => void }

export function TaskTick({ task, toggle, record }: TimeProps & { toggle: (task: Task) => void }) {
  const press = useRef<{ x: number; y: number; timer: number } | null>(null)
  function cancel() {
    if (!press.current) return
    window.clearTimeout(press.current.timer)
    press.current = null
  }
  useEffect(() => cancel, [])

  return <button className="tick" aria-label={(task.done ? '取消完成 ' : '完成 ') + task.title}
    title="点击切换完成状态，长按记录实际时间" aria-pressed={task.done} aria-keyshortcuts="Shift+Enter"
    onContextMenu={e => e.preventDefault()}
    onPointerDown={e => {
      e.stopPropagation()
      if (e.button !== 0 || !e.isPrimary) return
      const anchor = e.currentTarget
      anchor.setPointerCapture(e.pointerId)
      press.current = { x: e.clientX, y: e.clientY, timer: window.setTimeout(() => {
        press.current = null
        // Releasing after a hold must neither toggle the task nor dismiss the popover.
        blockReleaseClick()
        record({ task, anchor })
      }, 450) }
    }}
    onPointerMove={e => {
      const p = press.current
      if (p && Math.hypot(e.clientX - p.x, e.clientY - p.y) > 10) {
        cancel()
        blockReleaseClick()
      }
    }}
    onPointerUp={cancel} onPointerCancel={cancel} onLostPointerCapture={cancel} onBlur={cancel}
    onKeyDown={e => {
      if (e.key === 'Enter' && e.shiftKey) {
        e.preventDefault()
        record({ task, anchor: e.currentTarget })
      }
    }}
    onClick={e => { e.stopPropagation(); toggle(task) }}><Check /></button>
}

export function TimeButton({ task, record }: TimeProps) {
  const label = task.actual ? '编辑实际时间' : '补记实际时间'
  return <button className="time-button" data-recorded={!!task.actual} title={label}
    aria-label={label + ' ' + task.title} aria-haspopup="dialog" onPointerDown={e => e.stopPropagation()}
    onClick={e => { e.stopPropagation(); record({ task, anchor: e.currentTarget }) }}><Timer /></button>
}

export function timeDescription(task: Task) {
  const { plannedStart, minutes, actual } = task
  const plan = [plannedStart, duration(minutes)].filter(Boolean).join(' · ')
  return [
    plan && '预计 ' + plan,
    actual && '实际 ' + actual.start + ' – ' + (actual.nextDay ? '次日 ' : '') + actual.end + ' · ' + duration(elapsed(actual)),
  ].filter(Boolean).join('\n')
}

export function TaskDuration({ task }: { task: Task }) {
  const start = task.actual?.start ?? task.plannedStart
  const minutes = taskMinutes(task)
  if (!start && !minutes) return null
  return <div className="duration">
    {start ? <><time>{start}</time>{!!minutes && <span>{minutes % 60 ? minutes + ' 分' : duration(minutes)}</span>}</> :
      <><Clock3 />{minutes % 60 ? minutes + ' 分钟' : duration(minutes)}</>}
  </div>
}

function now() {
  return new Date().toTimeString().slice(0, 5)
}

export function TimePopover({ target, close, save }: {
  target: TimeTarget
  close: () => void
  save: (actual?: ActualTime) => void
}) {
  const { task, anchor } = target
  const ref = useRef<HTMLDialogElement>(null)
  const [start, setStart] = useState(task.actual?.start ?? task.plannedStart ?? '')
  const [end, setEnd] = useState(() => task.actual?.end ?? (task.date === dateKey() ? now() : ''))
  const [nextDay, setNextDay] = useState(task.actual?.nextDay ?? false)
  const actual = { start, end, nextDay }
  const minutes = elapsed(actual)
  const error = start && end && !minutes

  useLayoutEffect(() => {
    const dialog = ref.current!
    const viewport = window.visualViewport
    function position() {
      const rect = anchor.getBoundingClientRect()
      const top = (viewport?.offsetTop ?? 0) + 8
      const left = (viewport?.offsetLeft ?? 0) + 8
      const bottom = top + (viewport?.height ?? innerHeight) - 16
      const right = left + (viewport?.width ?? innerWidth) - 16
      dialog.style.maxHeight = bottom - top + 'px'
      dialog.style.maxWidth = right - left + 'px'
      const { width, height } = dialog.getBoundingClientRect()
      const x = rect.left + rect.width / 2 - width / 2
      const below = rect.bottom + 12 + height <= bottom || bottom - rect.bottom >= rect.top - top
      const y = below ? rect.bottom + 12 : rect.top - height - 12
      dialog.style.left = Math.max(left, Math.min(x, right - width)) + 'px'
      dialog.style.top = Math.max(top, Math.min(y, bottom - height)) + 'px'
    }
    dialog.showModal()
    position()
    window.addEventListener('resize', position)
    viewport?.addEventListener('resize', position)
    viewport?.addEventListener('scroll', position)
    return () => {
      window.removeEventListener('resize', position)
      viewport?.removeEventListener('resize', position)
      viewport?.removeEventListener('scroll', position)
      dialog.close()
    }
  }, [anchor])

  return <dialog ref={ref} className="time-popover" aria-label="记录实际时间"
    onClick={e => { if (e.target === e.currentTarget) close() }}
    onCancel={e => { e.stopPropagation(); close() }}>
    <form onSubmit={e => { e.preventDefault(); if (minutes) save(actual) }}>
      <header><Timer /><strong>{task.title}</strong>
        <button type="button" className="icon" aria-label="取消记录" onClick={close}><X /></button>
      </header>
      <div className="time-fields">
        <label htmlFor="actual-start">实际开始时间</label>
        <label htmlFor="actual-end">实际完成时间</label>
        <input id="actual-start" type="time" required value={start} onChange={e => setStart(e.target.value)} />
        <input id="actual-end" type="time" required value={end} onChange={e => setEnd(e.target.value)} />
      </div>
      <div className="time-result">
        <span aria-live="polite" className={error ? 'danger' : ''}>{error ?
          nextDay ? '用时不能超过 24 小时' : '完成时间需晚于开始时间' :
          minutes ? '用时 ' + duration(minutes) : '请填写起止时间'}</span>
        <label><input type="checkbox" checked={nextDay} onChange={e => setNextDay(e.target.checked)} />次日完成</label>
      </div>
      <footer>
        {task.actual && <button type="button" className="danger" onClick={() => save()}>清除记录</button>}
        <button type="button" className="quiet" onClick={close}>取消</button>
        <button className="primary" disabled={!minutes}><Check />{task.done ? '保存' : '保存并完成'}</button>
      </footer>
    </form>
  </dialog>
}
