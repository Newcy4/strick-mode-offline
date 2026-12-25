import { isOpenRule } from '../domain/repeats'
import { useRef, useState } from 'react'
import { AlertCircle, FileJson, Upload } from 'lucide-react'
import { Dialog } from '../components/Dialog'
import { parseBackup } from '../storage/backup'
import { latestTasks } from '../domain/planner'
import type { Planner } from '../domain/model'
import { dateKey } from '../domain/date'

export function BackupImport({ restore }: { restore: (data: Planner) => boolean }) {
  const picker = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [preview, setPreview] = useState<{ name: string; data: Planner }>()

  async function read(files: FileList) {
    if (loading || preview) return
    if (files.length !== 1 || !/\.json$/i.test(files[0].name)) {
      setError('请一次选择一个 .json 备份文件。')
      return
    }
    const file = files[0]
    setError('')
    setLoading(true)
    try {
      const source = await file.text()
      setPreview({ name: file.name, data: parseBackup(source) })
    } catch (e) {
      setError(e instanceof Error && !(e instanceof DOMException) ? e.message : '无法读取文件，请重新选择。')
    } finally {
      setLoading(false)
    }
  }

  function cancel() {
    setPreview(undefined)
    setError('')
  }

  return <>
    <input hidden ref={picker} type="file" accept=".json,application/json" aria-label="选择 JSON 备份"
      onChange={e => {
        if (e.target.files?.length) void read(e.target.files)
        e.target.value = ''
      }} />
    <button className="backup-drop" aria-haspopup="dialog" aria-label="导入 JSON 备份" disabled={loading}
      data-dragging={dragging || undefined} onClick={() => picker.current?.click()}
      onDragOver={e => {
        e.preventDefault()
        e.dataTransfer.dropEffect = 'copy'
        setDragging(true)
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={e => {
        e.preventDefault()
        setDragging(false)
        void read(e.dataTransfer.files)
      }}>
      <Upload />
      <span>{loading ? '正在校验备份…' : dragging ? '松开以校验备份' : '拖入 JSON 文件或点击导入'}
        <small>仅在本地读取，确认后覆盖当前数据</small>
      </span>
    </button>
    {!preview && error && <p className="backup-error" role="alert"><AlertCircle />{error}</p>}
    {preview && <Dialog title="确认导入备份" close={cancel}>
      <div className="backup-info">
        <strong><FileJson />{preview.name}</strong>
        <div>
          <span><b>{latestTasks(preview.data.tasks).length}</b>任务</span>
          <span><b>{preview.data.goals.length}</b>目标</span>
          <span><b>{preview.data.rules.filter(rule => isOpenRule(rule, dateKey())).length}</b>重复规则</span>
          <span><b>{preview.data.customCategories?.length ?? 0}</b>自定义分类</span>
          {!!preview.data.trash?.length && <span><b>{preview.data.trash.length}</b>回收站</span>}
        </div>
      </div>
      <p className="backup-warning"><strong>导入将覆盖当前浏览器中的看板数据，无法撤销。</strong>
        任务、回收站、目标、重复规则和分类将全部替换。保留主题色和「优先显示未完成」设置。</p>
      {error && <p className="backup-error" role="alert"><AlertCircle />{error}</p>}
      <footer>
        <button className="quiet" onClick={cancel}>取消</button>
        <button className="primary overwrite" onClick={() => {
          if (!restore(preview.data)) setError('写入失败，原数据未更改。请检查浏览器存储权限和剩余空间。')
        }}>确认覆盖并导入</button>
      </footer>
    </Dialog>}
  </>
}
