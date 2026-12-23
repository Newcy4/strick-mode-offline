import { CalendarDays, Check, Clock3, Inbox, RotateCcw, Trash2 } from 'lucide-react'
import { Dialog } from './Dialog'
import type { CategoryOption } from './categories'
import { addDays, dateKey } from './planner'
import { expiresAt, type DeletedTask } from './trash'

type Props = {
  items: DeletedTask[]
  categories: CategoryOption[]
  today: string
  close: () => void
  restore: (id: string) => void
}

function stamp(ms: number, today: string) {
  const date = new Date(ms)
  const day = dateKey(date)
  const label = day === today ? '今天' : day === addDays(today, -1) ? '昨天' : day.slice(5).replace('-', '/')
  return label + ' ' + date.toTimeString().slice(0, 5)
}

export function RecycleBin({ items, categories, today, close, restore }: Props) {
  return <Dialog title="回收站" close={close}>
    <section className="recycle-bin">
      <p><Clock3 />任务自删除起保留 7 天，到期自动清理</p>
      {!items.length && <div className="bin-empty">
        <Trash2 />
        <strong>回收站是空的</strong>
        删除的任务会暂时保存在这里
      </div>}
      {!!items.length && <ul>
        {items.map(item => {
          const { task } = item
          const category = categories.find(c => c.id === task.category)!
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
  </Dialog>
}
