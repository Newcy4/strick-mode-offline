import { useState } from 'react'
import { Check, ChevronDown, Link2, Pencil, Pin, Plus, Target, Trash2 } from 'lucide-react'
import { Dialog } from './Dialog'
import { cycleNames, goalStats, type Cycle, type Goal, type Planner } from './goals'
import type { Task } from './planner'

type GoalFormProps = {
  initial?: Goal
  close: () => void
  save: (goal: Goal) => void
  remove?: () => void
}

export function GoalForm({ initial, close, save, remove }: GoalFormProps) {
  const [title, setTitle] = useState(initial?.title ?? '')
  const [cycle, setCycle] = useState<Cycle>(initial?.cycle ?? 'week')
  const [target, setTarget] = useState(String(initial?.target ?? 3))
  const [manual, setManual] = useState(!!initial?.manual)
  const [value, setValue] = useState(String(initial?.manual?.value ?? 0))
  const [unit, setUnit] = useState(initial?.manual?.unit ?? '本')
  const [confirm, setConfirm] = useState(false)
  return <Dialog title={initial ? '编辑目标' : '新建目标'} close={close}>
    <form className="goal-form" onSubmit={e => {
      e.preventDefault()
      if (confirm) return
      if (!title.trim() || (manual && !unit.trim())) return
      save({
        id: initial?.id ?? crypto.randomUUID(), title: title.trim(),
        target: Number(target), cycle: manual ? 'total' : cycle,
        manual: manual ? { value: Number(value), unit: unit.trim() } : undefined,
      })
    }}>
      <input className="task-input" autoFocus required maxLength={40} aria-label="目标名称" placeholder="想达成什么？例如，坚持运动"
        value={title} onChange={e => setTitle(e.target.value)} />
      <div className="field"><strong>如何更新进度</strong>
        <div className="choices">
          <button type="button" aria-pressed={!manual} onClick={() => setManual(false)}>完成关联任务</button>
          <button type="button" aria-pressed={manual} onClick={() => setManual(true)}>手动记录</button>
        </div>
      </div>
      {!manual && <div className="field"><strong>统计周期</strong>
        <div className="choices">{(Object.keys(cycleNames) as Cycle[]).map(c =>
          <button type="button" key={c} aria-pressed={c === cycle} onClick={() => setCycle(c)}>{cycleNames[c]}</button>)}</div>
      </div>}
      <div className="goal-values">
        {manual && <label>当前进度<input type="number" min="0" step="any" required value={value} onChange={e => setValue(e.target.value)} /></label>}
        <label>{manual ? '目标值' : '计划完成任务数'}<input type="number" min={manual ? 0.01 : 1} step={manual ? 'any' : 1} required value={target} onChange={e => setTarget(e.target.value)} /></label>
        {manual && <label>单位<input maxLength={6} required value={unit} onChange={e => setUnit(e.target.value)} /></label>}
      </div>
      <p className="goal-hint">{manual ? '按累计值记录，关联任务不会改变进度。' : '每完成 1 项关联任务，按安排日期计入 1 项。任务池中的任务暂不计入。'}</p>
      {confirm ? <div className="confirm">
        <p>删除目标后，关联的任务会保留。</p>
        <button type="button" className="quiet" onClick={() => setConfirm(false)}>取消</button>
        <button type="button" className="danger" onClick={remove}>确认删除</button>
      </div> : <footer>
        {remove && <button type="button" title="删除目标" className="icon danger" onClick={() => setConfirm(true)}><Trash2 /></button>}
        <button type="button" className="quiet" onClick={close}>取消</button>
        <button type="submit" className="primary" disabled={!title.trim()}><Check />{initial ? '保存目标' : '创建目标'}</button>
      </footer>}
    </form>
  </Dialog>
}

type Stats = ReturnType<typeof goalStats>
export function GoalMeter({ goal, stats }: { goal: Goal; stats: Stats }) {
  return <span className="goal-meter">
    <span className="track"><span style={{ width: stats.percent + '%' }} /></span>
    <span>{stats.value} / {goal.target} {stats.unit}</span>
  </span>
}

function LinkTasks({ goal, tasks, close, apply }: {
  goal: Goal; tasks: Task[]; close: () => void; apply: (tasks: Task[]) => void
}) {
  const [selected, setSelected] = useState(() => new Set(tasks.filter(t => t.goalId === goal.id).map(t => t.id)))
  const [query, setQuery] = useState('')
  const results = tasks.filter(t => (!t.goalId || t.goalId === goal.id) && t.title.includes(query.trim()))
  return <Dialog title="关联已有任务" close={close}>
    <input type="search" placeholder="搜索任务名称" aria-label="搜索任务" value={query} onChange={e => setQuery(e.target.value)} />
    <p className="goal-hint">显示任务池和全部日期中未关联其他目标的任务。</p>
    <div className="link-list">
      {results.map(t => <label key={t.id}>
        <input type="checkbox" checked={selected.has(t.id)} onChange={e => {
          const next = new Set(selected)
          if (e.target.checked) next.add(t.id)
          else next.delete(t.id)
          setSelected(next)
        }} />
        <span>{t.title}</span><small>{t.date || '任务池'}</small>
      </label>)}
      {!results.length && <p className="empty">暂无匹配的任务</p>}
    </div>
    <footer>
      <button className="quiet" onClick={close}>取消</button>
      <button className="primary" onClick={() => apply(tasks.map(t => {
        if (selected.has(t.id)) return { ...t, goalId: goal.id }
        return t.goalId === goal.id ? { ...t, goalId: undefined } : t
      }))}>保存关联（{selected.size}）</button>
    </footer>
  </Dialog>
}

type GoalPanelProps = {
  data: Planner
  initialGoalId?: string
  cursor: string
  close: () => void
  commit: (data: Planner, text: string) => void
  editTask: (task: Task) => void
  addTask: (goalId: string) => void
  toggle: (task: Task) => void
}

export function GoalPanel({ data, initialGoalId, cursor, close, commit, editTask, addTask, toggle }: GoalPanelProps) {
  const { tasks, goals } = data
  const [active, setActive] = useState(initialGoalId ?? goals[0]?.id ?? '')
  const [form, setForm] = useState<Goal | 'new'>()
  const [link, setLink] = useState<Goal>()
  function save(goal: Goal) {
    const creating = form === 'new'
    const next = creating ? [goal, ...goals] : goals.map(g => g.id === goal.id ? goal : g)
    commit({ tasks, goals: next }, creating ? '已新建并置顶目标' : '已更新目标')
    setActive(goal.id)
    setForm(undefined)
  }
  function remove(goal: Goal) {
    const next = goals.filter(g => g.id !== goal.id)
    commit({
      goals: next,
      tasks: tasks.map(t => t.goalId === goal.id ? { ...t, goalId: undefined } : t),
    }, '目标已删除，任务已保留')
    setForm(undefined)
    setActive(next[0]?.id ?? '')
  }
  return <Dialog title="我的目标" close={close}
    action={<button className="primary" onClick={() => setForm('new')}><Plus />新建目标</button>}>
    <div className="goals">
      {goals.map((goal, index) => {
        const stats = goalStats(goal, tasks, cursor)
        const open = goal.id === active
        return <section key={goal.id} className={'goal-row' + (open ? ' expanded' : '')}>
          <button className="goal-heading" aria-expanded={open} onClick={() => setActive(open ? '' : goal.id)}>
            <span className="goal-icon">{stats.percent === 100 ? <Check /> : <Target />}</span>
            <span className="goal-info">
              <strong>{goal.title}</strong>
              <span>{cycleNames[goal.cycle]} · {stats.period}{index === 0 && ' · 已置顶'}</span>
              <GoalMeter goal={goal} stats={stats} />
            </span>
            <ChevronDown />
          </button>
          {open && <div className="goal-body">
            <div className="goal-actions">
              <button onClick={() => setForm(goal)}><Pencil />{goal.manual ? '记录进度 / 编辑' : '编辑目标'}</button>
              {index > 0 && <button onClick={() => commit({ tasks, goals: [goal, ...goals.filter(g => g !== goal)] }, '已置顶目标')}><Pin />置顶到看板</button>}
            </div>
            {goal.manual && <div className="quick-progress">
              <span>累计 {stats.value} {stats.unit}</span>
              <button onClick={() => save({ ...goal, manual: { value: stats.value + 1, unit: stats.unit }, demo: false })}>
                <Plus />1 {stats.unit}
              </button>
            </div>}
            <div className="linked">
              {stats.linked.map(t => <div key={t.id}>
                {t.date && <button className="tick" aria-pressed={t.done} aria-label={(t.done ? '取消完成 ' : '完成 ') + t.title} onClick={() => toggle(t)}><Check /></button>}
                <button className="linked-title" onClick={() => editTask(t)}>{t.title}</button>
                <small>{t.date || '任务池'}</small>
              </div>)}
              {!stats.linked.length && <p className="empty">当前周期还没有关联任务</p>}
            </div>
            <div className="goal-actions">
              <button onClick={() => setLink(goal)}><Link2 />关联已有任务</button>
              <button onClick={() => addTask(goal.id)}><Plus />新建任务</button>
            </div>
          </div>}
        </section>
      })}
      {!goals.length && <div className="no-goals"><Target /><h3>给日常任务一个方向</h3><p>例如，设定每周运动 3 次，完成关联的任务就能看到进度。</p></div>}
    </div>
    {form && <GoalForm initial={form === 'new' ? undefined : form} save={save} close={() => setForm(undefined)}
      remove={form === 'new' ? undefined : () => remove(form)} />}
    {link && <LinkTasks goal={link} tasks={tasks} close={() => setLink(undefined)}
      apply={next => { commit({ tasks: next, goals }, '已更新关联任务'); setLink(undefined) }} />}
  </Dialog>
}
