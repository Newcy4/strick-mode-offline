import type { PointerEvent } from 'react'
import { BookOpen, BriefcaseBusiness, Coffee, Dumbbell, Gamepad2, GripVertical, LockKeyhole, Repeat2, Tag } from 'lucide-react'
import type { CategoryOption } from '../domain/categories'
import { DeferButton, DeferralBadge, LockedCard, type DeferTarget } from '../tasks/Deferral'
import { paddedMonthDay } from '../domain/date'
import { priorityNames, type Category, type Goal, type Task } from '../domain/model'
import { GoalSymbol } from '../goals/GoalIcon'
import { NotePreview } from '../tasks/NotePreview'
import { prioritySurface } from '../tasks/Priority'
import { TaskDuration, TaskTick, TimeButton, timeDescription, type TimeTarget } from '../tasks/TaskTime'

const icons: Partial<Record<Category, typeof Tag>> = { fun: Gamepad2, work: BriefcaseBusiness, study: BookOpen, health: Dumbbell, life: Coffee }

export type CardMode = 'pool' | 'day' | 'month' | 'detail'

type Props = {
  task: Task
  mode: CardMode
  copies: number
  category: CategoryOption
  next?: Task
  goal?: Goal
  week: string[]
  today: string
  pendingFirst: boolean
  finishing: boolean
  dragging: boolean
  stops: (task: Task) => Task[]
  start: (event: PointerEvent<HTMLElement>, task: Task) => void
  edit: (task: Task) => void
  toggle: (task: Task) => void
  record: (target: TimeTarget) => void
  defer: (target: DeferTarget) => void
  openGoal: (id: string) => void
}

export function TaskCard({
  task: t, mode, copies, category, next, goal, week, today, pendingFirst, finishing, dragging,
  stops, start, edit, toggle, record, defer, openGoal,
}: Props) {
  const { tone, label } = category
  if (t.cancellation) return <button className={'card cancelled-card ' + mode} data-task={t.id} aria-label={t.title + '，已取消，查看取消记录'}
    title={t.cancellation.reason || '查看取消记录'} onClick={() => edit(t)}>
    <LockKeyhole /><span className="card-title">{t.title}</span>
    {mode !== 'month' && <small>已取消 · {label}</small>}
  </button>
  if (next && mode !== 'pool') return <LockedCard task={t} next={next} mode={mode} tone={tone} />

  const Icon = icons[t.category] ?? Tag
  const priority = t.priority && priorityNames[t.priority]
  const compact = mode === 'month'
  const inPool = mode === 'pool'
  const hasNote = !compact && !inPool && !!t.notes?.trim()
  const deferButton = <DeferButton task={t} today={today} open={defer} />
  return <article data-task={t.id} {...prioritySurface(t.priority)} data-group={pendingFirst ? Number(t.done) : undefined}
    data-leaving={pendingFirst && finishing || undefined}
    className={['card', mode, tone, t.done && 'done', dragging && 'source'].filter(Boolean).join(' ')}
    title={[t.title, priority, timeDescription(t), goal && '目标 · ' + goal.title, t.notes].filter(Boolean).join('\n')}
    onPointerDown={e => start(e, t)} onClick={() => edit(t)}>
    {inPool && <GripVertical className="grip" />}
    <button className="card-title" aria-description={priority} onClick={e => { e.stopPropagation(); edit(t) }}>{t.title}</button>
    {!compact && <div className="tag"><Icon /><span>{label}</span>
      {deferButton}
      <TimeButton task={t} record={record} />
    </div>}
    {compact && deferButton}
    {!compact && <div className="card-meta">
      <TaskDuration task={t} />
      {(goal || (!inPool && t.repeat) || hasNote) && <div className="card-marks">
        {goal && <button title={'查看目标 · ' + goal.title} onPointerDown={e => e.stopPropagation()}
          onClick={e => { e.stopPropagation(); openGoal(goal.id) }}><GoalSymbol icon={goal.icon} /></button>}
        {!inPool && t.repeat && <Repeat2 aria-label="重复任务" />}
        {hasNote && <NotePreview notes={t.notes} />}
      </div>}
    </div>}
    {inPool && t.repeat && !t.previousId && <span className="pool-repeat"><Repeat2 />{week.includes(today) ? '本周' : paddedMonthDay(week[0]) + ' 起'}待排 {copies} 次</span>}
    {t.previousId && <DeferralBadge stops={stops(t)} />}
    {priority && <span className="priority-dot" title={priority} aria-hidden="true" />}
    {!inPool && <TaskTick task={t} toggle={toggle} record={record} />}
  </article>
}
