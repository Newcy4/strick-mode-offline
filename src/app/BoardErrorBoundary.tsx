import { Component, type ReactNode } from 'react'
import { dateKey } from '../domain/date'
import { BackupExport } from '../settings/BackupExport'

export class BoardErrorBoundary extends Component<{ children: ReactNode }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (!this.state.failed) return this.props.children
    return <main className="board-recovery options" data-theme="forest">
      <h1>看板暂时无法显示</h1>
      <p role="alert">可以先导出浏览器中最后保存的原始数据，再重新加载。文件可能需要修复后才能导入。</p>
      <div>
        <BackupExport today={dateKey()} recovery />
        <button onClick={() => window.location.reload()}>重新加载</button>
      </div>
    </main>
  }
}
