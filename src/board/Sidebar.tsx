import type { ReactNode } from 'react'
import { PanelLeftClose, Settings2, Trash2, X } from 'lucide-react'

type Props = {
  children: ReactNode
  collapseSidebar: () => void
  closeDrawer: () => void
  trashCount: number
  openBin: () => void
  openSettings: () => void
}

export function Sidebar({ children, collapseSidebar, closeDrawer, trashCount, openBin, openSettings }: Props) {
  return <aside>
    <div className="brand">
      <svg className="brand-mark" viewBox="0 0 36 36" aria-hidden="true">
        <rect width="36" height="36" rx="11" fill="var(--primary)" />
        <path fill="var(--on-primary)" d="M8 16 14 7h15l-6 9Z" />
        <path fill="var(--mark-detail)" d="M7 29l6-9h15l-6 9Z" />
      </svg>
      Strick Mode
      <button className="icon desktop" aria-label="收起侧边栏" onClick={collapseSidebar}><PanelLeftClose /></button>
      <button className="icon mobile" aria-label="关闭" onClick={closeDrawer}><X /></button>
    </div>
    {children}
    <button className="bin-entry" aria-label="回收站" aria-haspopup="dialog" onClick={openBin}>
      <Trash2 />回收站
      {!!trashCount && <span className="count">{trashCount}</span>}
    </button>
    <button className="settings" onClick={openSettings}><Settings2 />看板设置</button>
  </aside>
}
