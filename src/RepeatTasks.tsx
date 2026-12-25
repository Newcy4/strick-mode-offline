import { useState } from 'react'
import { CalendarDays, ChevronRight, Inbox, Plus, Repeat2 } from 'lucide-react'
import { Dialog } from './Dialog'
import { description, isOpenRule } from './repeats'
import type { Goal, WeeklyRule } from './domain/model'
import { weekdays } from './domain/date'
import { limits } from './domain/limits'

export type RepeatDraft = { previous?: WeeklyRule; goalId?: string }
export type Pattern = 'once' | 'count' | 'days'

export function PatternPicker({ pattern, setPattern, locked, amount, setAmount, days, setDays }: {
  pattern: Pattern
  setPattern: (value: Pattern) => void
  locked: boolean
  amount: string
  setAmount: (value: string) => void
  days: number[]
  setDays: (value: number[]) => void
}) {
  return <div className="field pattern">
    <strong><Repeat2 />重复</strong>
    <div className="choices">
      {!locked && <button type="button" aria-pressed={pattern === 'once'} onClick={() => setPattern('once')}>不重复</button>}
      <button type="button" aria-pressed={pattern === 'count'} onClick={() => setPattern('count')}><Inbox />每周次数</button>
      <button type="button" aria-pressed={pattern === 'days'} onClick={() => setPattern('days')}><CalendarDays />固定星期</button>
    </div>
    {pattern === 'count' && <div className="repeat-count">
      每周
      <button type="button" aria-label="减少次数" onClick={() => setAmount(String(Math.max(1, Number(amount) - 1)))}>−</button>
      <input type="number" required min={1} max={limits.weeklyCount} aria-label="每周次数" value={amount} onChange={e => setAmount(e.target.value)} />
      <button type="button" aria-label="增加次数" onClick={() => setAmount(String(Math.min(limits.weeklyCount, Number(amount) + 1)))}>+</button>
      次，先放入任务池
    </div>}
    {pattern === 'days' && <div className="repeat-days">
      {weekdays.map((day, i) => <button key={day} type="button" aria-label={'周' + day} aria-pressed={days.includes(i)}
        onClick={() => setDays(days.includes(i) ? days.filter(d => d !== i) : [...days, i].sort())}>{day}</button>)}
      <button type="button" aria-pressed={days.length === 7} onClick={() => setDays([0, 1, 2, 3, 4, 5, 6])}>每天</button>
    </div>}
  </div>
}

type ManagerProps = {
  rules: WeeklyRule[]
  goals: Goal[]
  today: string
  monday: string
  goalId?: string
  edit: (draft: RepeatDraft) => void
  stop: (rule: WeeklyRule) => void
  close: () => void
}

export function RepeatManager({ rules, goals, today, monday, goalId, edit, stop, close }: ManagerProps) {
  const [confirm, setConfirm] = useState<string>()
  const list = rules.filter(r => isOpenRule(r, today) && (!goalId || r.template.goalId === goalId))
  return <Dialog title="重复任务" close={close}>
    <div className="rules">
      {list.map(rule => {
        const goal = goals.find(g => g.id === rule.template.goalId)
        const from = monday > rule.start ? monday : rule.start
        return <section key={rule.id}>
          <button className="rule-edit" onClick={() => edit({ previous: rule })}>
            <Repeat2 /><span><strong>{rule.template.title}</strong><small>{description(rule)}{rule.stopOn && ` · ${rule.stopOn} 停止`}{rule.template.plannedStart && ' · ' + rule.template.plannedStart}{goal && ' · ' + goal.title}</small></span><ChevronRight />
          </button>
          {confirm === rule.id ? <div className="confirm">
            <p>从 {from} 起停止重复？已完成、改过或移动过的任务都会保留。</p>
            <button onClick={() => setConfirm(undefined)}>取消</button>
            <button className="danger" onClick={() => { stop(rule); setConfirm(undefined) }}>确认停止</button>
          </div> : <button className="stop-rule" onClick={() => setConfirm(rule.id)}>停止重复</button>}
        </section>
      })}
      {!list.length && <p className="empty">设置每周次数，或直接安排到固定的星期。</p>}
      <button className="primary" onClick={() => edit({ goalId })}><Plus />新建重复任务</button>
    </div>
  </Dialog>
}
