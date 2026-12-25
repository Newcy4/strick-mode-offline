import { useState } from 'react'
import { Check, ChevronDown, GripVertical, Link2, Pencil, Pin, Plus, Repeat2, Target } from 'lucide-react'
import { IconButton } from './GoalIcon'
import { Dialog } from '../components/Dialog'
import { goalStats, linkableTasks } from '../domain/goals'
import { useSortableList } from '../components/useSortableList'
import { TaskTick, type TimeTarget } from '../tasks/TaskTime'
import { stackPool } from '../domain/repeats'
import { cycleNames, type Goal, type GoalIcon, type Task } from '../domain/model'
import { GoalForm } from './GoalForm'
import { GoalMeter } from './GoalMeter'

function LinkTasks({ cursor, goal, tasks, close, apply }: {
  cursor: string
  goal: Goal; tasks: Task[]; close: () => void; apply: (selected: ReadonlySet<string>) => void
}) {
  const available = linkableTasks(tasks, goal.id, cursor)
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
      <button className="primary" onClick={() => apply(selected)}>保存关联（{selected.size}）</button>
    </footer>
  </Dialog>
}

export type GoalActions = {
  save: (goal: Goal, creating: boolean) => void
  remove: (id: string) => string
  icon: (id: string, icon?: GoalIcon) => void
  advance: (id: string) => void
  pin: (id: string) => void
  reorder: (ids: string[]) => void
  link: (id: string, selected: ReadonlySet<string>) => void
}

type GoalPanelProps = {
  goals: Goal[]
  tasks: Task[]
  initialGoalId?: string
  cursor: string
  close: () => void
  actions: GoalActions
  editTask: (task: Task) => void
  addTask: (goalId: string) => void
  repeat: (goalId: string) => void
  toggle: (task: Task) => void
  record: (target: TimeTarget) => void
}

export function GoalPanel({ tasks, goals, initialGoalId, cursor, close, actions, editTask, addTask, repeat, toggle, record }: GoalPanelProps) {
  const [active, setActive] = useState(initialGoalId ?? '')
  const [sorting, setSorting] = useState(false)
  const { drag, target, start, onKeyDown } = useSortableList(goals, ordered => {
    actions.reorder(ordered.map(goal => goal.id))
  })
  const [form, setForm] = useState<Goal | 'new'>()
  const [linkId, setLinkId] = useState<string>()
  const link = goals.find(goal => goal.id === linkId)
  function save(goal: Goal) {
    actions.save(goal, form === 'new')
    setActive(goal.id)
    setForm(undefined)
  }
  function remove(goal: Goal) {
    const first = actions.remove(goal.id)
    setForm(undefined)
    setActive(first)
  }
  return <Dialog className="goals-dialog" title="我的目标" close={close}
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
        const over = target?.before === goal.id
        return <section key={goal.id} data-sort-id={goal.id}
          className={['goal-row', open && 'expanded', over && 'insert-before', drag?.task.id === goal.id && 'source'].filter(Boolean).join(' ')}>
          {sorting && <button className="sort-handle" aria-label={'移动目标 ' + goal.title}
            onPointerDown={e => start(e, goal)} onKeyDown={e => onKeyDown(e, index)}><GripVertical /></button>}
          <div className="goal-head">
            {!sorting && <IconButton value={goal.icon} title={goal.title} complete={stats.percent === 100}
              change={icon => actions.icon(goal.id, icon)} />}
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
              {index > 0 && <button onClick={() => actions.pin(goal.id)}><Pin />置顶到看板</button>}
            </div>
            {goal.manual && <div className="quick-progress">
              <span>累计 {stats.value} {stats.unit}</span>
              <button onClick={() => actions.advance(goal.id)}>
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
              <button onClick={() => setLinkId(goal.id)}><Link2 />关联已有任务</button>
              <button onClick={() => repeat(goal.id)}><Repeat2 />重复任务</button>
              <button onClick={() => addTask(goal.id)}><Plus />新建任务</button>
            </div>
          </div>}
        </section>
      })}
      {!goals.length && <div className="no-goals"><Target /><h3>给日常任务一个方向</h3><p>例如，设定每周运动 3 次，完成关联的任务就能看到进度。</p></div>}
      {target && !target.before && <div className="insert-end" />}
    </div>
    {drag && <div className="ghost health" ref={drag.ghostRef}>{drag.task.title}</div>}
    {form && <GoalForm initial={form === 'new' ? undefined : form} save={save} close={() => setForm(undefined)}
      remove={form === 'new' ? undefined : () => remove(form)} />}
    {link && <LinkTasks key={link.id} cursor={cursor} goal={link} tasks={tasks} close={() => setLinkId(undefined)}
      apply={selected => { actions.link(link.id, selected); setLinkId(undefined) }} />}
  </Dialog>
}
