import { useState, type ReactNode } from 'react'
import { ChevronRight, ListCollapse, X } from 'lucide-react'
import type { Category, CategoryOption } from './categories'
import { AnchoredDialog } from './Dialog'
import { usePreference } from './preferences'
import type { stackPool } from './repeats'

type Stack = ReturnType<typeof stackPool>[number]
type PoolProps = {
  pool: Stack[]
  categories: CategoryOption[]
  renderCard: (stack: Stack) => ReactNode
  line: (before?: string) => ReactNode
}

function PoolGroup({ category, stacks, renderCard, line }: Pick<PoolProps, 'renderCard' | 'line'> & {
  category: CategoryOption
  stacks: Stack[]
}) {
  const [open, setOpen] = useState(false)
  const first = stacks[0].task.id
  return <div className="slot pool-group">
    {!open && line(first)}
    <button className={'pool-summary ' + category.tone} aria-expanded={open}
      data-sort-id={open ? undefined : first} onClick={() => setOpen(!open)}>
      <ChevronRight /><i />{category.label}<span className="count">{stacks.length}</span>
    </button>
    {open && stacks.map(renderCard)}
  </div>
}

export function PoolList({ pool, categories, renderCard, line }: PoolProps) {
  const { value, choose, unsaved } = usePreference<string>('strick-mode.pool-folded', '[]', saved => {
    const ids = JSON.parse(saved)
    return Array.isArray(ids) && ids.every(id => typeof id === 'string')
  })
  const [anchor, setAnchor] = useState<HTMLButtonElement>()
  const [draft, setDraft] = useState<Category[]>([])
  const saved = new Set<string>(JSON.parse(value))
  const folded = new Map(categories.filter(c => saved.has(c.id)).map(c => [c.id, c]))
  const groups = new Map<Category, Stack[]>()
  for (const stack of pool) {
    const id = stack.task.category
    const group = groups.get(id)
    if (group) group.push(stack)
    else groups.set(id, [stack])
  }
  const close = () => setAnchor(undefined)

  return <>
    <div className="pool-list" data-scroll>
      {pool.map(stack => {
        const category = folded.get(stack.task.category)
        if (!category) return renderCard(stack)
        // Replace the first card in place. Folding never changes the saved task order.
        const stacks = groups.get(category.id)!
        return stacks[0] === stack && <PoolGroup key={'group-' + category.id} category={category}
          stacks={stacks} renderCard={renderCard} line={line} />
      })}
      {line()}
      {!pool.length && <p className="empty">把暂未安排的任务放在这里</p>}
    </div>
    <button className="pool-fold-entry" aria-haspopup="dialog" onClick={e => {
      setDraft([...folded.keys()])
      setAnchor(e.currentTarget)
    }}>
      <ListCollapse />分类折叠
      {folded.size > 0 && <span className="count">{folded.size}</span>}
    </button>
    {unsaved && <small role="alert">折叠设置未能保存，仅本次有效。</small>}
    {anchor && <AnchoredDialog anchor={anchor} className="pool-fold-picker" title="分类折叠" close={close}>
      <header><strong>分类折叠</strong><button className="icon" aria-label="关闭" onClick={close}><X /></button></header>
      <p>勾选的分类默认收起，点击分类名可展开。</p>
      <div className="pool-fold-options">
        {categories.map(({ id, label, tone }) => <label key={id} className={tone}>
          <input type="checkbox" checked={draft.includes(id)} aria-label={label} onChange={e =>
            setDraft(e.target.checked ? [...draft, id] : draft.filter(item => item !== id))} />
          <i />{label}<small>{groups.get(id)?.length ?? 0}</small>
        </label>)}
      </div>
      <footer>
        <button disabled={!draft.length} onClick={() => setDraft([])}>全部展开</button>
        <button className="primary" onClick={() => { choose(JSON.stringify(draft)); close() }}>完成</button>
      </footer>
    </AnchoredDialog>}
  </>
}
