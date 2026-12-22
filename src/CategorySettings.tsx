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

type Props = { data: Planner; close: () => void; save: (next: CustomCategory[]) => void }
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
    <div className="category-list">
      {custom.map(c => <button key={c.id} className={c.tone} onClick={() => edit(c)} aria-pressed={editing?.id === c.id}>
        <i />{c.label}<Pencil />
      </button>)}
    </div>
    <form onSubmit={e => {
      e.preventDefault()
      if (!label || duplicate) return
      save(editing ? custom.map(c => c.id === editing.id ? { ...c, tone, label } : c)
        : [...custom, { id: `custom-${crypto.randomUUID()}`, tone, label }])
      edit()
    }}>
      <input className="task-input" autoFocus placeholder="输入分类名称" aria-label="分类名称" required maxLength={8}
        value={name} onChange={e => setName(e.target.value)} />
      <Swatches tone={tone} change={setTone} />
      <p className="goal-hint">{duplicate ? '已有同名分类' : used ? '任务或重复规则正在使用这个分类，可以改名和换色。' : '自定义分类会显示在任务编辑、看板筛选和统计中。'}</p>
      <footer>
        {editing && !used && <button type="button" className="icon danger" title="删除分类"
          onClick={() => { save(custom.filter(c => c.id !== editing.id)); edit() }}><Trash2 /></button>}
        {editing && <button type="button" className="quiet" onClick={() => edit()}>取消编辑</button>}
        <button className="primary" disabled={!label || duplicate}>{editing ? <><Check />保存分类</> : <><Plus />添加分类</>}</button>
      </footer>
    </form>
  </Dialog>
}
