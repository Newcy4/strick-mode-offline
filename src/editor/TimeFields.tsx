import { CalendarDays, Clock3, X } from 'lucide-react'
import { DatePicker } from '../components/DatePicker'
import { TimePicker } from '../components/TimePicker'
import { limits } from '../domain/limits'
import type { Task } from '../domain/model'

type Estimate = Pick<Task, 'plannedStart' | 'minutes'>

export function EstimateFields({ plannedStart, minutes, invalid, update }: Estimate & {
  invalid: boolean
  update: (patch: Partial<Estimate>) => void
}) {
  return <>
    <div className="planned-start">
      <label htmlFor="planned-start"><Clock3 />预计开始时间 <small>选填</small></label>
      <TimePicker id="planned-start" label="预计开始时间" value={plannedStart ?? ''}
        onChange={plannedStart => update({ plannedStart })} />
      {plannedStart && <button type="button" className="icon" aria-label="清除预计开始时间"
        onClick={() => update({ plannedStart: undefined })}><X /></button>}
    </div>
    <div className="field"><strong><Clock3 />预计用时（分钟）</strong>
      <div className="dates">
        {[15, 30, 45, 60].map(n => <button key={n} type="button" aria-pressed={minutes === n} onClick={() => update({ minutes: n })}>{n}</button>)}
        <input aria-label="预计用时" type="number" placeholder="不限" min="0" max={limits.plannedMinutes}
          aria-invalid={invalid} aria-describedby={invalid ? 'minutes-error' : undefined}
          value={minutes || ''} onChange={e => update({ minutes: Number(e.target.value) })} />
      </div>
      {invalid && <p role="alert" id="minutes-error">预计用时需为 0 到 {limits.plannedMinutes} 之间的整数，留空表示不限。</p>}
    </div>
  </>
}

export function RepeatStopField({ value, min, invalid, byCount, change }: {
  value: string
  min: string
  invalid: boolean
  byCount: boolean
  change: (value: string) => void
}) {
  return <div className="repeat-stop">
    <div className="planned-start">
      <label htmlFor="repeat-stop"><CalendarDays />停止重复日期 <small>选填</small></label>
      <DatePicker id="repeat-stop" label="停止重复日期" value={value} min={min} onChange={change} />
      {value && <button type="button" className="icon" aria-label="清除停止重复日期" onClick={() => change('')}><X /></button>}
    </div>
    {invalid ? <p role="alert">请选择 {min} 或之后的日期。</p> :
      value && <p>{byCount ? '当天起不再发放新一周的任务，已发放的保留。' : '从当天起不再生成任务。'}</p>}
  </div>
}
