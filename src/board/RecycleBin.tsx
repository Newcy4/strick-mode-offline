import { useState } from 'react'
import { CalendarDays, Check, Clock3, Inbox, RotateCcw, Trash2 } from 'lucide-react'
import { Dialog } from '../components/Dialog'
import type { CategoryOption } from '../domain/categories'
import { expiresAt } from '../domain/trash'
import type { Category, DeletedTask } from '../domain/model'
import { addDays, dateKey, paddedMonthDay } from '../domain/date'

type Props = {
  items: DeletedTask[]
  categoryFor: (id: Category) => CategoryOption
  today: string
  close: () => void
  restore: (id: string) => void
  empty: () => boolean
}

function stamp(ms: number, today: string) {
  const date = new Date(ms)
  const day = dateKey(date)
  const label = day === today ? '今天' : day === addDays(today, -1) ? '昨天' : paddedMonthDay(day)
  return label + ' ' + date.toTimeString().slice(0, 5)
}

export function RecycleBin({ items, categoryFor, today, close, restore, empty }: Props) {
  // A new list from another tab or automatic expiry requires a fresh confirmation.
  const [confirming, setConfirming] = useState<DeletedTask[]>()
  const [failed, setFailed] = useState(false)
  const cancel = () => setConfirming(undefined)
  return <Dialog className="recycle-bin-dialog" title="回收站" close={close} action={
    <button className="empty-bin danger" disabled={!items.length} aria-haspopup="dialog"
      onClick={() => { setFailed(false); setConfirming(items) }}>
      <Trash2 />清空回收站
    </button>
  }>
    <section className="recycle-bin">
      <p><Clock3 />任务自删除起保留 7 天，到期自动清理</p>
      {!items.length && <div className="bin-empty" role="status">
        <Trash2 />
        <strong>回收站是空的</strong>
        删除的任务会暂时保存在这里
      </div>}
      {!!items.length && <ul>
        {items.map(item => {
          const { task } = item
          const category = categoryFor(task.category)
          return <li key={item.id} className={category.tone}>
            <div>
              <strong title={task.title}>{task.done && <Check aria-label="已完成" />}{task.title}</strong>
              <div className="bin-meta">
                <span>{category.label}</span>
                {task.date ? <><CalendarDays />{task.date.replaceAll('-', '/')}</> : <><Inbox />任务池</>}
                {task.plannedStart && ' ' + task.plannedStart}
              </div>
              <small title={stamp(expiresAt(item), today) + ' 自动清理'}>{stamp(item.deletedAt, today)} 删除</small>
            </div>
            <button aria-label={'恢复 ' + task.title} onClick={() => restore(item.id)}><RotateCcw />恢复</button>
          </li>
        })}
      </ul>}
    </section>
    {confirming === items && <Dialog title="确认清空回收站？" close={cancel}>
      <p className="empty-bin-warning">将永久删除回收站中的 <strong>{items.length} 项任务</strong>。清空后无法撤销，也无法从回收站恢复。</p>
      {failed && <p role="alert" className="backup-error">无法保存到浏览器，回收站未清空。请稍后重试。</p>}
      <footer>
        <button className="quiet" onClick={cancel}>取消</button>
        <button className="primary danger" onClick={() => {
          if (empty()) cancel()
          else setFailed(true)
        }}>确认清空</button>
      </footer>
    </Dialog>}
  </Dialog>
}
