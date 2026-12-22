import { useEffect, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'

type DialogProps = { title: string; close: () => void; children: ReactNode; action?: ReactNode }

export function Dialog({ title, close, children, action }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return <dialog ref={ref} aria-label={title} onCancel={e => {
    // Escape dismisses only the top dialog, even when nested in settings.
    e.stopPropagation()
    close()
  }} onClick={e => {
    if (e.target === e.currentTarget) close()
  }}>
    <div className="dialog-inner">
      <header><h2>{title}</h2>{action}<button className="icon" aria-label="关闭" onClick={close}><X /></button></header>
      {children}
    </div>
  </dialog>
}
