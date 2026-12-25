import { LockKeyhole, Trash2 } from 'lucide-react'
import { operationTime } from '../tasks/Deferral'
import type { Goal, PlanRecord, Task } from '../domain/model'

type Props = {
  task: Task
  record: PlanRecord
  category?: string
  goal?: Goal
  restore: () => void
}

export function CancellationRecord({ task, record, category, goal, restore }: Props) {
  return <section className="cancel-record" aria-label="取消记录">
    <h3>{task.title}</h3>
    <small>{task.date || '任务池'} · {category}{goal && ' · ' + goal.title}</small>
    <div>
      <strong><LockKeyhole />已取消</strong>
      <time>{operationTime(record.at)}</time>
      <p>原因 · {record.reason || '未填写'}</p>
    </div>
    {task.notes && <p>{task.notes}</p>}
    <footer>
      <small>删除记录后可重新编辑和安排</small>
      <button className="primary" onClick={restore}><Trash2 />删除取消记录</button>
    </footer>
  </section>
}
