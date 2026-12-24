import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react'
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

export function AnchoredDialog({ anchor, title, className, close, children, preferBelow }: DialogProps & {
  anchor: HTMLElement
  className: string
  preferBelow?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const dialog = ref.current!
    const viewport = window.visualViewport
    function position() {
      const rect = anchor.getBoundingClientRect()
      const top = (viewport?.offsetTop ?? 0) + 8
      const left = (viewport?.offsetLeft ?? 0) + 8
      const bottom = top + (viewport?.height ?? innerHeight) - 16
      const right = left + (viewport?.width ?? innerWidth) - 16
      const spaceBelow = bottom - rect.bottom - 12
      dialog.style.maxHeight = (preferBelow && spaceBelow >= 280 ? spaceBelow : bottom - top) + 'px'
      dialog.style.maxWidth = right - left + 'px'
      const { width, height } = dialog.getBoundingClientRect()
      const x = rect.left + rect.width / 2 - width / 2
      const below = rect.bottom + 12 + height <= bottom || bottom - rect.bottom >= rect.top - top
      const y = below ? rect.bottom + 12 : rect.top - height - 12
      dialog.style.left = Math.max(left, Math.min(x, right - width)) + 'px'
      dialog.style.top = Math.max(top, Math.min(y, bottom - height)) + 'px'
    }
    dialog.showModal()
    position()
    window.addEventListener('resize', position)
    viewport?.addEventListener('resize', position)
    viewport?.addEventListener('scroll', position)
    return () => {
      window.removeEventListener('resize', position)
      viewport?.removeEventListener('resize', position)
      viewport?.removeEventListener('scroll', position)
      dialog.close()
    }
  }, [anchor, preferBelow])

  return <dialog ref={ref} className={'anchored-dialog ' + className} aria-label={title}
    onClick={e => { if (e.target === e.currentTarget) close() }}
    onCancel={e => { e.stopPropagation(); close() }}>
    {children}
  </dialog>
}
