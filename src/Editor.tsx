import { useState } from 'react'
import { CalendarDays, Check, Clock3, Copy, Inbox, Trash2, Target, Plus } from 'lucide-react'
import { addDays, categories, labels, type Task } from './planner'
import { Dialog } from './Dialog'
import { GoalForm } from './GoalPanel'
import type { Goal } from './goals'

type EditorProps = {
  goals: Goal[]
  newGoal: (goal: Goal) => void
  initial: Task
  today: string
  close: () => void
  save: (task: Task) => void
  remove: () => void
}

export function Editor({ goals, newGoal, initial, today, close, save, remove }: EditorProps) {
  const [task, setTask] = useState(initial)
  const [creating, setCreating] = useState(false)
  const update = (patch: Partial<Task>) => setTask({ ...task, ...patch })
  return <Dialog title={task.id ? '编辑任务' : '新建任务'} close={close}>
    <form onSubmit={e => {
      e.preventDefault()
      if (task.title.trim()) save({ ...task, title: task.title.trim(), demo: false })
    }}>
      <input autoFocus required maxLength={120} aria-label="任务名称" className="task-input" placeholder="想做点什么？"
        value={task.title} onChange={e => update({ title: e.target.value })} />
      <div className="field"><strong>分类</strong>
        <div className="choices">{categories.map(category =>
          <button key={category} type="button" className={category} aria-pressed={task.category === category}
            onClick={() => update({ category })}><i />{labels[category]}</button>)}</div>
      </div>
      <div className="field"><strong><CalendarDays />安排日期</strong>
        <div className="dates">
          <button type="button" aria-pressed={!task.date} onClick={() => update({ date: '' })}><Inbox />任务池</button>
          <button type="button" aria-pressed={task.date === today} onClick={() => update({ date: today })}>今天</button>
          <button type="button" aria-pressed={task.date === addDays(today, 1)} onClick={() => update({ date: addDays(today, 1) })}>明天</button>
          <input type="date" aria-label="安排日期" min="1000-01-01" max="9999-12-31" value={task.date} onChange={e => update({ date: e.target.value })} />
        </div>
      </div>
      <div className="field"><strong><Clock3 />预计用时（分钟）</strong>
        <div className="dates">
          {[15, 30, 45, 60].map(n => <button key={n} type="button" aria-pressed={task.minutes === n} onClick={() => update({ minutes: n })}>{n}</button>)}
          <input aria-label="预计用时" type="number" placeholder="不限" min="0" max="1440" value={task.minutes || ''} onChange={e => update({ minutes: Number(e.target.value) })} />
        </div>
      </div>
      <div className="goal-choice">
        <Target />
        <select aria-label="关联目标" value={task.goalId ?? ''} onChange={e => update({ goalId: e.target.value || undefined })}>
          <option value="">不关联目标</option>
          {goals.map(g => <option key={g.id} value={g.id}>{g.title}</option>)}
        </select>
        <button type="button" onClick={() => setCreating(true)}><Plus />新建目标</button>
      </div>
      <textarea aria-label="备注" maxLength={2000} placeholder="添加备注…" value={task.notes} onChange={e => update({ notes: e.target.value })} />
      <footer>
        {task.id && <>
          <button type="button" title="删除任务" className="icon danger" onClick={remove}><Trash2 /></button>
          <button type="button" title="复制为新任务" className="icon" onClick={() => update({ id: '', done: false })}><Copy /></button>
        </>}
        <button type="button" className="quiet" onClick={close}>取消</button>
        <button type="submit" className="primary" disabled={!task.title.trim()}><Check />{task.id ? '保存' : '创建任务'}</button>
      </footer>
    </form>
    {creating && <GoalForm close={() => setCreating(false)} save={goal => {
      newGoal(goal)
      update({ goalId: goal.id })
      setCreating(false)
    }} />}
  </Dialog>
}
