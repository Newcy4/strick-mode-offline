import { useState } from 'react'
import { CalendarClock, CalendarDays, Check, Copy, Inbox, Trash2, Plus, Settings } from 'lucide-react'
import { DatePicker } from '../components/DatePicker'
import { CancellationRecord } from './CancellationRecord'
import { EstimateFields, RepeatStopField } from './TimeFields'
import { GoalSymbol } from '../goals/GoalIcon'
import { categoryOptions, findCategory } from '../domain/categories'
import { CategorySettings, type CategoryActions } from './CategorySettings'
import type { PlanChange } from '../domain/planner'
import { ActualTimeFields } from '../tasks/TaskTime'
import { Dialog } from '../components/Dialog'
import { DeferPopover, DeferralHistory } from '../tasks/Deferral'
import { GoalForm } from '../goals/GoalForm'
import {
  copyDraft, followGoal, repeatDefaults, ruleFromDraft, suggestionFields, switchPattern, validateDraft, type RepeatDraft,
} from './taskDraft'
import { PatternPicker } from './RepeatTasks'
import { PriorityPicker } from '../tasks/Priority'
import { TaskNameInput } from './TaskNameInput'
import type { Goal, Planner, Task, WeeklyRule } from '../domain/model'
import { addDays, weekOf } from '../domain/date'
import { limits } from '../domain/limits'

type EditorProps = {
  data: Planner
  categoryActions: CategoryActions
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

export function Editor({ data, categoryActions, cursor, draft, saveRule, newGoal, initial, stops, today, close, save, changePlan, restorePlan, remove }: EditorProps) {
  const { goals } = data
  const categories = categoryOptions(data)
  const [categoryDialog, setCategoryDialog] = useState<'create' | 'manage'>()
  const [task, setTask] = useState(initial)
  const category = findCategory(categories, task.category)?.id ?? 'work'
  // A category transfer can update the rule while its editor stays open.
  const original = draft?.previous
  const previous = original && data.rules.find(r => r.id === original.id && r.start === original.start)
  const goal = goals.find(g => g.id === task.goalId)
  const [fields, setFields] = useState(() => repeatDefaults(initial, cursor, goal, draft && { ...draft, previous }))
  const { pattern, amount, days, start, stopOn } = fields
  const monday = weekOf(cursor)[0]
  const setStart = (start: string) => setFields({ ...fields, start })
  const { repeating, minStop, invalidStop, invalidDate, canSave } = validateDraft(task, initial, fields, today, previous)
  const [creating, setCreating] = useState(false)
  const [planAnchor, setPlanAnchor] = useState<HTMLButtonElement>()
  const update = (patch: Partial<Task>) => setTask({ ...task, ...patch })
  const history = task.previousId && !repeating && <DeferralHistory stops={stops} categories={categories} />
  if (task.cancellation) return <Dialog title="编辑任务" close={close}>
    {history}
    <CancellationRecord task={task} record={task.cancellation} category={findCategory(categories, category)?.label}
      goal={goal} restore={restorePlan} />
  </Dialog>
  const planButton = task.id && !repeating && !task.done &&
    <button className="plan-button" type="button" aria-haspopup="dialog" disabled={!canSave}
      onClick={e => setPlanAnchor(e.currentTarget)}><CalendarClock />计划有变</button>
  const editor = <Dialog title={repeating ? previous ? '编辑重复任务' : '新建重复任务' : task.id ? '编辑任务' : '新建任务'} close={close} action={planButton}>
    <form className="task-form" onSubmit={e => {
      e.preventDefault()
      if (!canSave) return
      const edited = { ...task, category, title: task.title.trim(), demo: false }
      if (repeating) saveRule(ruleFromDraft(edited, fields, previous), previous)
      else save(edited)
    }}>
      {history}
      <TaskNameInput value={task.title} today={today} categories={categories} source={!task.id && !previous ? data : undefined}
        change={title => update({ title })}
        reuse={suggestion => update(suggestionFields(initial, suggestion))} />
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
        <PatternPicker pattern={pattern} locked={!!draft} amount={amount} days={days}
          setPattern={next => setFields(switchPattern(fields, next, task, cursor, goal))}
          setAmount={amount => setFields({ ...fields, amount, customCount: true })}
          setDays={days => setFields({ ...fields, days })} />}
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
      <EstimateFields minutes={task.minutes} plannedStart={task.plannedStart} update={update} />
      {repeating && <RepeatStopField value={stopOn} min={minStop} invalid={invalidStop}
        byCount={pattern === 'count'} change={stopOn => setFields({ ...fields, stopOn })} />}
      {task.done && !repeating && <div className="editor-actual">
        <ActualTimeFields value={task.actual}
          change={time => update({ actual: time.start || time.end || time.nextDay ? time : undefined })}
          clear={() => update({ actual: undefined })} />
      </div>}
      <div className="goal-choice">
        <GoalSymbol icon={goal?.icon} />
        <select aria-label="关联目标" value={task.goalId ?? ''} onChange={e => {
          const linked = goals.find(g => g.id === e.target.value)
          if (!previous) setFields(followGoal(fields, linked))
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
          <button type="button" title="复制为新任务" className="icon" onClick={() => setTask(copyDraft(task))}><Copy /></button>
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
    {categoryDialog && <CategorySettings mode={categoryDialog} categories={categories} selected={category}
      actions={categoryActions} close={() => setCategoryDialog(undefined)} select={selected => {
        update({ category: selected })
        setCategoryDialog(undefined)
      }} />}
  </>
}
