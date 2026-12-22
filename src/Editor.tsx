import { useEffect, useRef, useState, type ReactNode } from 'react'
import { CalendarDays, Check, Clock3, Copy, Inbox, Trash2, X } from 'lucide-react'
import { addDays, categories, labels, type Task } from './planner'

export function Dialog({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return <dialog ref={ref} aria-label={title} onCancel={close} onClick={e => {
    if (e.target === e.currentTarget) close()
  }}>
    <div className="dialog-inner">
      <header><h2>{title}</h2><button className="icon" aria-label="关闭" onClick={close}><X /></button></header>
      {children}
    </div>
  </dialog>
}

type EditorProps = {
  initial: Task
  today: string
  close: () => void
  save: (task: Task) => void
  remove: () => void
}

export function Editor({ initial, today, close, save, remove }: EditorProps) {
  const [task, setTask] = useState(initial)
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
  </Dialog>
}
