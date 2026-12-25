import { useState } from 'react'
import type { Planner } from '../domain/model'
import { rawPlanner } from '../storage/plannerStorage'

function download(json: string, filename: string) {
  const link = document.createElement('a')
  const url = URL.createObjectURL(new Blob([json], { type: 'application/json;charset=utf-8' }))
  try {
    link.href = url
    link.download = filename
    link.click()
  } finally {
    // Give the browser time to start the download before releasing the blob.
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
}

type Props = { today: string } & ({ stored: Planner } | { recovery: true })

export function BackupExport(props: Props) {
  const [error, setError] = useState('')
  const recovery = 'recovery' in props
  function exportFile() {
    setError('')
    try {
      const json = recovery ? rawPlanner() : JSON.stringify(props.stored, null, 2)
      if (json === null) return setError('浏览器中没有可导出的看板数据。')
      const prefix = recovery ? 'strick-mode-recovery-' : 'strick-mode-'
      download(json, prefix + props.today + '.json')
    } catch {
      setError('导出失败，请检查浏览器的存储和下载权限。')
    }
  }
  return <>
    <button type="button" className="backup-export" onClick={exportFile}>
      {recovery ? '导出本地原始数据' : '导出任务和目标'}
    </button>
    {error && <p role="alert" className="backup-error">{error}</p>}
  </>
}
