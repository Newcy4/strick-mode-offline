import { useState } from 'react'
import { Check, Trash2 } from 'lucide-react'
import { Dialog } from '../components/Dialog'
import { IconButton } from './GoalIcon'
import { cycleNames, type Cycle, type Goal } from '../domain/model'
import { limits } from '../domain/limits'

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
