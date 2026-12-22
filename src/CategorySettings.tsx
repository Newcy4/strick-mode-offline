import { useState } from 'react'
import { Check, Pencil, Plus, Trash2 } from 'lucide-react'
import { categoryOptions, tones, type CustomCategory, type Tone } from './categories'
import type { Planner } from './goals'
import { Dialog } from './Dialog'

export function Swatches({ tone, change }: { tone: Tone; change: (tone: Tone) => void }) {
  return <div className="swatches">
    {(Object.keys(tones) as Tone[]).map(t =>
      <button type="button" key={t} className={t} aria-pressed={t === tone} title={tones[t]}
        aria-label={tones[t]} onClick={() => change(t)} />)}
  </div>
}

type Props = { data: Planner; close: () => void; save: (next: CustomCategory[], created?: CustomCategory['id']) => void }
export function CategorySettings({ data, close, save }: Props) {
  const custom = data.customCategories ?? []
  const [editing, setEditing] = useState<CustomCategory>()
  const [name, setName] = useState('')
  const [tone, setTone] = useState<Tone>('teal')
  const label = name.trim()
  const duplicate = label === '全部' || categoryOptions(custom).some(c => c.id !== editing?.id && c.label.toLowerCase() === label.toLowerCase())
  const used = editing && (data.tasks.some(t => t.category === editing.id) || data.rules.some(r => r.template.category === editing.id))
  function edit(category?: CustomCategory) {
    setName(category?.label ?? '')
    setTone(category?.tone ?? 'teal')
    setEditing(category)
  }
  return <Dialog title="自定义分类" close={close}>
    <form onSubmit={e => {
      e.preventDefault()
      if (!label || duplicate) return
      if (editing) {
        save(custom.map(c => c.id === editing.id ? { ...c, tone, label } : c))
      } else {
        const created: CustomCategory = { id: `custom-${crypto.randomUUID()}`, tone, label }
        save([...custom, created], created.id)
      }
    }}>
      <input className="task-input" autoFocus placeholder="输入分类名称" aria-label="分类名称" required maxLength={8}
        value={name} onChange={e => setName(e.target.value)} />
      <Swatches tone={tone} change={setTone} />
      <p className="goal-hint" aria-live="polite">
        {duplicate ? '已有同名分类' : !editing ? '创建后自动选中，可在其他任务中使用。'
          : used ? '任务或重复规则正在使用这个分类，可以改名和换色。' : '分类名称和颜色会同步更新。'}
      </p>
      <footer>
        {editing && !used && <button type="button" className="icon danger" title="删除分类"
          onClick={() => save(custom.filter(c => c.id !== editing.id))}><Trash2 /></button>}
        <button type="button" className="quiet" onClick={() => editing ? edit() : close()}>{editing ? '取消编辑' : '取消'}</button>
        <button className="primary" disabled={!label || duplicate}>{editing ? <><Check />保存分类</> : <><Plus />创建并选中</>}</button>
      </footer>
    </form>
    {custom.length > 0 && <div className="category-list">
      <h3>管理已有分类</h3>
      {custom.map(c => <button key={c.id} className={c.tone} onClick={() => edit(c)} aria-pressed={editing?.id === c.id}>
        <i />{c.label}<Pencil />
      </button>)}
    </div>}
  </Dialog>
}
