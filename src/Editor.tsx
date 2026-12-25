import { useState } from 'react'
import { CalendarClock, CalendarDays, Check, Clock3, Copy, Inbox, LockKeyhole, Trash2, Plus, Settings, X } from 'lucide-react'
import { DatePicker } from './components/DatePicker'
import { TimePicker } from './components/TimePicker'
import { GoalSymbol } from './GoalIcon'
import { categoryOptions, findCategory } from './categories'
import { CategorySettings } from './CategorySettings'
import { canSchedule, type PlanChange } from './planner'
import { ActualTimeFields } from './TaskTime'
import { Dialog } from './Dialog'
import { DeferPopover, DeferralHistory, operationTime } from './Deferral'
import { GoalForm } from './GoalPanel'
import { PatternPicker, type Pattern, type RepeatDraft } from './RepeatTasks'
import { PriorityPicker } from './Priority'
import { TaskNameInput } from './TaskNameInput'
import type { Goal, Planner, Task, WeeklyRule } from './domain/model'
import { addDays, elapsed, weekOf, weekday } from './domain/date'
import { limits } from './domain/limits'

type EditorProps = {
  data: Planner
  saveCategories: (next: Planner) => void
  cursor: string
  draft?: RepeatDraft
  saveRule: (rule: WeeklyRule, previous?: WeeklyRule) => void
  newGoal: (goal: Goal) => void
  initial: Task
  stops: Task[]
  today: string
  close: () => void
  save: (task: Task) => void
  changePlan: (task: Task, change: PlanChange) => void
  restorePlan: () => void
  remove: () => void
}

export function Editor({ data, saveCategories, cursor, draft, saveRule, newGoal, initial, stops, today, close, save, changePlan, restorePlan, remove }: EditorProps) {
  const { goals } = data
  const categories = categoryOptions(data)
  const [categoryDialog, setCategoryDialog] = useState<'create' | 'manage'>()
  const [task, setTask] = useState(initial)
  const category = findCategory(categories, task.category)?.id ?? 'work'
  // A category transfer can update the rule while its editor stays open.
  const original = draft?.previous
  const previous = original && data.rules.find(r => r.id === original.id && r.start === original.start)
  const schedule = previous?.schedule
  const goal = goals.find(g => g.id === task.goalId)
  const [pattern, setPattern] = useState<Pattern>(schedule && 'days' in schedule ? 'days' : draft ? 'count' : 'once')
  const [amount, setAmount] = useState(String(schedule && 'count' in schedule ? schedule.count : (goal?.cycle === 'week' ? Math.min(goal.target, limits.weeklyCount) : 1)))
  const [customCount, setCustomCount] = useState(false)
  const [days, setDays] = useState(schedule && 'days' in schedule ? schedule.days : [weekday(initial.date || cursor)])
  const monday = weekOf(cursor)[0]
  const first = previous ? (previous.start > monday ? previous.start : monday) :
    task.id ? addDays(monday, 7) : weekOf(initial.date || cursor)[0]
  const [start, setStart] = useState(first)
  const [stopOn, setStopOn] = useState(previous?.stopOn ?? '')
  const repeating = pattern !== 'once'
  const minStop = previous ? start : addDays(start, 1)
  const invalidStop = repeating && !!stopOn && stopOn < minStop
  const invalidTime = !repeating && !!task.actual && !elapsed(task.actual)
  const invalidDate = !repeating && !!task.id && !canSchedule(initial, task.date, today)
  const validMinutes = Number.isInteger(task.minutes) && task.minutes >= 0 && task.minutes <= limits.plannedMinutes
  const canSave = !invalidStop && validMinutes && !!task.title.trim() && !invalidTime && !invalidDate && (pattern !== 'days' || !!days.length)
  const [creating, setCreating] = useState(false)
  const [planAnchor, setPlanAnchor] = useState<HTMLButtonElement>()
  const update = (patch: Partial<Task>) => setTask({ ...task, ...patch })
  const history = task.previousId && !repeating && <DeferralHistory stops={stops} categories={categories} />
  if (task.cancellation) return <Dialog title="编辑任务" close={close}>
    {history}
    <section className="cancel-record" aria-label="取消记录">
      <h3>{task.title}</h3>
      <small>{task.date || '任务池'} · {findCategory(categories, category)?.label}{goal && ' · ' + goal.title}</small>
      <div>
        <strong><LockKeyhole />已取消</strong>
        <time>{operationTime(task.cancellation.at)}</time>
        <p>原因 · {task.cancellation.reason || '未填写'}</p>
      </div>
      {task.notes && <p>{task.notes}</p>}
      <footer>
        <small>删除记录后可重新编辑和安排</small>
        <button className="primary" onClick={restorePlan}><Trash2 />删除取消记录</button>
      </footer>
    </section>
  </Dialog>
  const planButton = task.id && !repeating && !task.done &&
    <button className="plan-button" type="button" aria-haspopup="dialog" disabled={!canSave}
      onClick={e => setPlanAnchor(e.currentTarget)}><CalendarClock />计划有变</button>
  const editor = <Dialog title={repeating ? previous ? '编辑重复任务' : '新建重复任务' : task.id ? '编辑任务' : '新建任务'} close={close} action={planButton}>
    <form className="task-form" onSubmit={e => {
      e.preventDefault()
      const title = task.title.trim()
      if (!canSave) return
      if (!repeating) {
        save({ ...task, category, title, demo: false })
        return
      }
      const { minutes, plannedStart, priority, goalId, notes } = task
      saveRule({
        id: previous?.id ?? crypto.randomUUID(), start: weekOf(start)[0], stopOn: stopOn || undefined,
        schedule: pattern === 'count' ? { count: Number(amount) } : { days },
        template: { title, category, priority, minutes, plannedStart, goalId, notes },
      }, previous)
    }}>
      {history}
      <TaskNameInput value={task.title} today={today} categories={categories} source={!task.id && !previous ? data : undefined}
        change={title => update({ title })}
        reuse={({ title, category, priority, plannedStart, minutes, goalId, notes }) => {
          // Preserve the destination chosen in the day timeline or goal panel.
          update({
            title, category, priority, notes,
            goalId: initial.goalId ?? goalId,
            plannedStart: initial.plannedStart ?? plannedStart,
            minutes: initial.plannedStart ? initial.minutes : minutes,
          })
        }} />
      <div className="field">
        <strong>分类
          <button type="button" className="icon manage-categories" title="管理分类" aria-label="管理分类" aria-haspopup="dialog"
            onClick={() => setCategoryDialog('manage')}><Settings /></button>
        </strong>
        <div className="choices category-choices">
          {categories.map(c => <button key={c.id} type="button" className={c.tone} aria-pressed={category === c.id}
            onClick={() => update({ category: c.id })}><i />{c.label}</button>)}
          <button type="button" className="customize-category" aria-haspopup="dialog"
            onClick={() => setCategoryDialog('create')}><Plus />自定义</button>
        </div>
      </div>
      <PriorityPicker value={task.priority} change={priority => update({ priority })} />
      {task.repeat ? <p className="goal-hint">重复任务 · 编辑或删除仅影响这一次。整组修改请打开任务池的「重复任务」。</p> :
        <PatternPicker pattern={pattern} locked={!!draft} setPattern={next => {
          if (pattern === 'once') {
            if (!task.id) setStart(weekOf(task.date || cursor)[0])
            if (!customCount && goal?.cycle === 'week') setAmount(String(Math.min(limits.weeklyCount, goal.target)))
            setDays([weekday(task.date || cursor)])
          }
          setPattern(next)
        }} setAmount={v => { setCustomCount(true); setAmount(v) }} amount={amount} days={days} setDays={setDays} />}
      {repeating ? <div className="repeat-start">
        <label>起始周<DatePicker label="起始周" disabled={!!previous} value={start}
          onChange={day => setStart(weekOf(day)[0])} /></label>
        <p>{previous ? '从该周起修改，保留已完成和手动调整的安排。' :
          task.id ? '保留原任务，从所选周开始另建重复任务。' : '从所选周的周一开始，每周自动安排。'}</p>
      </div> : <div className="field"><strong><CalendarDays />安排日期</strong>
        <div className="dates">
          <button type="button" aria-pressed={!task.date} onClick={() => update({ date: '' })}><Inbox />任务池</button>
          <button type="button" aria-pressed={task.date === today} onClick={() => update({ date: today })}>今天</button>
          <button type="button" aria-pressed={task.date === addDays(today, 1)} onClick={() => update({ date: addDays(today, 1) })}>明天</button>
          <DatePicker label="安排日期" value={task.date} min={task.previousId ? today : undefined}
            onChange={date => update({ date })} />
        </div>
        {invalidDate && <p role="alert">已推迟的任务只能改到今天或之后，也可以收回任务池。</p>}
      </div>}
      {repeating && !previous && <div className="start-presets">
        <button type="button" aria-pressed={start === monday} onClick={() => setStart(monday)}>所选周开始</button>
        <button type="button" aria-pressed={start === addDays(monday, 7)} onClick={() => setStart(addDays(monday, 7))}>下一周开始</button>
      </div>}
      <div className="planned-start">
        <label htmlFor="planned-start"><Clock3 />预计开始时间 <small>选填</small></label>
        <TimePicker id="planned-start" label="预计开始时间" value={task.plannedStart ?? ''}
          onChange={plannedStart => update({ plannedStart })} />
        {task.plannedStart && <button type="button" className="icon" aria-label="清除预计开始时间"
          onClick={() => update({ plannedStart: undefined })}><X /></button>}
      </div>
      <div className="field"><strong><Clock3 />预计用时（分钟）</strong>
        <div className="dates">
          {[15, 30, 45, 60].map(n => <button key={n} type="button" aria-pressed={task.minutes === n} onClick={() => update({ minutes: n })}>{n}</button>)}
          <input aria-label="预计用时" type="number" placeholder="不限" min="0" max={limits.plannedMinutes} value={task.minutes || ''} onChange={e => update({ minutes: Number(e.target.value) })} />
        </div>
      </div>
      {repeating && <div className="repeat-stop">
        <div className="planned-start">
          <label htmlFor="repeat-stop"><CalendarDays />停止重复日期 <small>选填</small></label>
          <DatePicker id="repeat-stop" label="停止重复日期" value={stopOn} min={minStop} onChange={setStopOn} />
          {stopOn && <button type="button" className="icon" aria-label="清除停止重复日期" onClick={() => setStopOn('')}><X /></button>}
        </div>
        {invalidStop ? <p role="alert">请选择 {minStop} 或之后的日期。</p> :
          stopOn && <p>{pattern === 'count' ? '当天起不再发放新一周的任务，已发放的保留。' : '从当天起不再生成任务。'}</p>}
      </div>}
      {task.done && !repeating && <div className="editor-actual">
        <ActualTimeFields value={task.actual}
          change={time => update({ actual: time.start || time.end || time.nextDay ? time : undefined })}
          clear={() => update({ actual: undefined })} />
      </div>}
      <div className="goal-choice">
        <GoalSymbol icon={goal?.icon} />
        <select aria-label="关联目标" value={task.goalId ?? ''} onChange={e => {
          const linked = goals.find(g => g.id === e.target.value)
          if (!customCount && !previous && linked?.cycle === 'week') setAmount(String(Math.min(limits.weeklyCount, linked.target)))
          update({ goalId: linked?.id })
        }}>
          <option value="">不关联目标</option>
          {goals.map(g => <option key={g.id} value={g.id}>{g.title}</option>)}
        </select>
        <button type="button" onClick={() => setCreating(true)}><Plus />新建目标</button>
      </div>
      <textarea aria-label="备注" maxLength={limits.notes} placeholder="添加备注…" value={task.notes} onChange={e => update({ notes: e.target.value })} />
      <footer>
        {task.id && !repeating && <>
          <button type="button" aria-label="删除任务" title={task.previousId ? '删除本次安排，恢复上一步' : '删除任务'} className="icon danger" onClick={remove}><Trash2 /></button>
          <button type="button" title="复制为新任务" className="icon" onClick={() => update({ id: '', done: false, actual: undefined, repeat: undefined, previousId: undefined, deferral: undefined })}><Copy /></button>
        </>}
        <button type="button" className="quiet" onClick={close}>取消</button>
        <button type="submit" className="primary" disabled={!canSave}><Check />{repeating ? previous ? '保存规则' : '创建重复任务' : task.id ? '保存' : '创建任务'}</button>
      </footer>
    </form>
    {creating && <GoalForm close={() => setCreating(false)} save={goal => {
      newGoal(goal)
      update({ goalId: goal.id })
      setCreating(false)
    }} />}
  </Dialog>
  return <>
    {editor}
    {planAnchor && <DeferPopover draftDate={task.date} target={{ anchor: planAnchor, task: { ...task, date: initial.date } }}
      today={today} close={() => setPlanAnchor(undefined)}
      save={change => changePlan({ ...task, date: initial.date, title: task.title.trim(), category, demo: false }, change)} />}
    {categoryDialog && <CategorySettings mode={categoryDialog} data={data} selected={category}
      reorder={categoryOrder => saveCategories({ ...data, categoryOrder })}
      close={() => setCategoryDialog(undefined)} save={(next, selected) => {
        saveCategories(next)
        update({ category: selected })
        setCategoryDialog(undefined)
      }} />}
  </>
}
