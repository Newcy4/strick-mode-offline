import { useState } from 'react'
import { Check, ChevronDown, GripVertical, Link2, Pencil, Pin, Plus, Repeat2, Target, Trash2 } from 'lucide-react'
import { IconButton } from './GoalIcon'
import { Dialog } from './Dialog'
import { goalStats } from './goals'
import { successors } from './planner'
import { useDrag } from './drag'
import { TaskTick, type TimeTarget } from './TaskTime'
import { inRepeatWeek, occurrence, stackPool } from './repeats'
import { cycleNames, type Cycle, type Goal, type Planner, type Task } from './domain/model'
import { weekOf } from './domain/date'
import { limits } from './domain/limits'

type GoalFormProps = {
  initial?: Goal
  close: () => void
  save: (goal: Goal) => void
  remove?: () => void
}

export function GoalForm({ initial, close, save, remove }: GoalFormProps) {
  const [title, setTitle] = useState(initial?.title ?? '')
  const [icon, setIcon] = useState(initial?.icon)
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
        id: initial?.id ?? crypto.randomUUID(), title: title.trim(), icon,
        target: Number(target), cycle: manual ? 'total' : cycle,
        manual: manual ? { value: Number(value), unit: unit.trim() } : undefined,
      })
    }}>
      <div className="goal-name">
        <IconButton value={icon} title={title} change={setIcon} />
        <input className="task-input" autoFocus required maxLength={limits.goalTitle} aria-label="目标名称" placeholder="想达成什么？例如，坚持运动"
          value={title} onChange={e => setTitle(e.target.value)} />
      </div>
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
        {manual && <label>单位<input maxLength={limits.goalUnit} required value={unit} onChange={e => setUnit(e.target.value)} /></label>}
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

function LinkTasks({ cursor, goal, tasks, close, apply }: {
  cursor: string
  goal: Goal; tasks: Task[]; close: () => void; apply: (tasks: Task[]) => void
}) {
  const monday = weekOf(cursor)[0]
  const locked = successors(tasks)
  const inScope = (t: Task) => !t.cancellation && !locked.has(t.id) && inRepeatWeek(t, monday)
  const available = tasks.filter(t => inScope(t) && (!t.goalId || t.goalId === goal.id))
  const [selected, setSelected] = useState(() => new Set(available.filter(t => t.goalId === goal.id).map(t => t.id)))
  const [query, setQuery] = useState('')
  const results = available.filter(t => t.title.includes(query.trim()))
  return <Dialog title="关联已有任务" close={close}>
    <input type="search" placeholder="搜索任务名称" aria-label="搜索任务" value={query} onChange={e => setQuery(e.target.value)} />
    <p className="goal-hint">显示未关联其他目标的任务。重复任务仅显示所选周。</p>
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
        if (!inScope(t) || selected.has(t.id) === (t.goalId === goal.id)) return t
        return occurrence(t, { goalId: selected.has(t.id) ? goal.id : undefined })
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
  repeat: (goalId: string) => void
  toggle: (task: Task) => void
  record: (target: TimeTarget) => void
}

export function GoalPanel({ data, initialGoalId, cursor, close, commit, editTask, addTask, repeat, toggle, record }: GoalPanelProps) {
  const { tasks, goals } = data
  const [active, setActive] = useState(initialGoalId ?? '')
  const [sorting, setSorting] = useState(false)
  function reorder(goal: Goal, index: number) {
    if (index < 0 || index >= goals.length || goals[index].id === goal.id) return
    const ordered = goals.filter(g => g.id !== goal.id)
    ordered.splice(index, 0, goal)
    commit({ ...data, goals: ordered }, '已调整目标顺序')
  }
  const { drag, start } = useDrag<Goal>((goal, { before }) => {
    const rest = goals.filter(g => g.id !== goal.id)
    reorder(goal, before ? rest.findIndex(g => g.id === before) : rest.length)
  })
  const [form, setForm] = useState<Goal | 'new'>()
  const [link, setLink] = useState<Goal>()
  function save(goal: Goal) {
    const creating = form === 'new'
    const next = creating ? [goal, ...goals] : goals.map(g => g.id === goal.id ? goal : g)
    commit({ ...data, goals: next }, creating ? '已新建并置顶目标' : '已更新目标')
    setActive(goal.id)
    setForm(undefined)
  }
  function remove(goal: Goal) {
    const next = goals.filter(g => g.id !== goal.id)
    commit({
      ...data, goals: next,
      rules: data.rules.map(r => r.template.goalId === goal.id
        ? { ...r, template: { ...r.template, goalId: undefined } } : r),
      tasks: tasks.map(t => t.goalId === goal.id ? { ...t, goalId: undefined } : t),
      trash: data.trash?.map(item => item.task.goalId === goal.id
        ? { ...item, task: { ...item.task, goalId: undefined } } : item),
    }, '目标已删除，任务已保留')
    setForm(undefined)
    setActive(next[0]?.id ?? '')
  }
  return <Dialog title="我的目标" close={close}
    action={<div className="goal-controls">
      {goals.length > 1 && <button className="sort-toggle" aria-pressed={sorting}
        onClick={() => setSorting(!sorting)}>{sorting ? <Check /> : <GripVertical />}{sorting ? '完成排序' : '排序'}</button>}
      {!sorting && <button className="primary" onClick={() => setForm('new')}><Plus />新建目标</button>}
    </div>}>
    {sorting && <p className="sort-hint">拖动左侧手柄调整顺序，前三项会按顺序显示在周看板上。</p>}
    <div className={'goals' + (sorting ? ' sorting' : '')} data-zone="goals" data-date="" data-scroll>
      {goals.map((goal, index) => {
        const stats = goalStats(goal, tasks, cursor)
        const open = !sorting && goal.id === active
        const over = drag?.target?.before === goal.id
        return <section key={goal.id} data-sort-id={goal.id}
          className={['goal-row', open && 'expanded', over && 'insert-before', drag?.task.id === goal.id && 'source'].filter(Boolean).join(' ')}>
          {sorting && <button className="sort-handle" aria-label={'移动目标 ' + goal.title}
            onPointerDown={e => start(e, goal)} onKeyDown={e => {
              if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
              e.preventDefault()
              reorder(goal, index + (e.key === 'ArrowUp' ? -1 : 1))
            }}><GripVertical /></button>}
          <div className="goal-head">
            {!sorting && <IconButton value={goal.icon} title={goal.title} complete={stats.percent === 100}
              change={icon => commit({ ...data, goals: goals.map(g => g.id === goal.id ? { ...g, icon, demo: false } : g) }, '已更新目标图标')} />}
            <button className="goal-heading" aria-expanded={open} disabled={sorting} onClick={() => setActive(open ? '' : goal.id)}>
              <span className="goal-info">
                <span className="goal-title"><strong title={goal.title}>{goal.title}</strong>
                  {index === 0 && <Pin aria-label="已置顶" />}
                  <span>{cycleNames[goal.cycle]}</span>
                </span>
                <GoalMeter goal={goal} stats={stats} />
              </span>
              {!sorting && <ChevronDown />}
            </button>
          </div>
          {open && <div className="goal-body">
            <div className="goal-actions">
              <small>{stats.period}</small>
              <button onClick={() => setForm(goal)}><Pencil />{goal.manual ? '记录进度 / 编辑' : '编辑目标'}</button>
              {index > 0 && <button onClick={() => commit({ ...data, goals: [goal, ...goals.filter(g => g !== goal)] }, '已置顶目标')}><Pin />置顶到看板</button>}
            </div>
            {goal.manual && <div className="quick-progress">
              <span>累计 {stats.value} {stats.unit}</span>
              <button onClick={() => save({ ...goal, manual: { value: stats.value + 1, unit: stats.unit }, demo: false })}>
                <Plus />1 {stats.unit}
              </button>
            </div>}
            <div className="linked">
              {stackPool(stats.linked).map(({ task: t, copies }) => <div key={t.id}>
                {t.date && <TaskTick task={t} toggle={toggle} record={record} />}
                <button className="linked-title" onClick={() => editTask(t)}>{t.title}</button>
                <small>{t.date || (t.repeat && !t.previousId ? '待排 ' + copies.length + ' 次' : '任务池')}</small>
              </div>)}
              {!stats.linked.length && <p className="empty">当前周期还没有关联任务</p>}
            </div>
            <div className="goal-actions">
              <button onClick={() => setLink(goal)}><Link2 />关联已有任务</button>
              <button onClick={() => repeat(goal.id)}><Repeat2 />重复任务</button>
              <button onClick={() => addTask(goal.id)}><Plus />新建任务</button>
            </div>
          </div>}
        </section>
      })}
      {!goals.length && <div className="no-goals"><Target /><h3>给日常任务一个方向</h3><p>例如，设定每周运动 3 次，完成关联的任务就能看到进度。</p></div>}
      {drag?.target && !drag.target.before && <div className="insert-end" />}
    </div>
    {drag && <div className="ghost health" style={{ left: drag.x, top: drag.y }}>{drag.task.title}</div>}
    {form && <GoalForm initial={form === 'new' ? undefined : form} save={save} close={() => setForm(undefined)}
      remove={form === 'new' ? undefined : () => remove(form)} />}
    {link && <LinkTasks cursor={cursor} goal={link} tasks={tasks} close={() => setLink(undefined)}
      apply={next => { commit({ ...data, tasks: next }, '已更新关联任务'); setLink(undefined) }} />}
  </Dialog>
}
