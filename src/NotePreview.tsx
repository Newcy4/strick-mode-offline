import { useLayoutEffect, useRef, useState } from 'react'
import { StickyNote } from 'lucide-react'

export function NotePreview({ notes }: { notes: string }) {
  const [open, setOpen] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const text = useRef<HTMLTextAreaElement>(null)

  useLayoutEffect(() => {
    if (!open) return
    const box = panel.current!
    const area = text.current!
    const anchor = button.current!.getBoundingClientRect()
    // The top layer escapes both the scrolling board and the day dialog.
    box.showPopover()
    const below = innerHeight - anchor.bottom
    const above = anchor.top
    area.style.height = 'auto'
    // Measure without the scrollbar. Engines round fractional line heights differently.
    area.style.overflowY = 'hidden'
    const limit = Math.min(220, Math.max(above, below) - 16)
    area.style.height = Math.min(area.scrollHeight + 1, limit) + 'px'
    if (area.scrollHeight > area.clientHeight) area.style.overflowY = 'auto'
    const { width, height } = box.getBoundingClientRect()
    const up = below < height + 8 && above > below
    const center = anchor.left + anchor.width / 2
    box.style.left = Math.max(8, Math.min(center - width / 2, innerWidth - width - 8)) + 'px'
    box.style.top = (up ? anchor.top - height + 2 : anchor.bottom - 2) + 'px'
    box.classList.toggle('above', up)

    function dismiss(event: Event) {
      if (event.target !== area) setOpen(false)
    }
    function escape(event: KeyboardEvent) {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation()
      setOpen(false)
    }
    window.addEventListener('keydown', escape, true)
    window.addEventListener('scroll', dismiss, true)
    window.addEventListener('resize', dismiss)
    return () => {
      window.removeEventListener('keydown', escape, true)
      window.removeEventListener('scroll', dismiss, true)
      window.removeEventListener('resize', dismiss)
      box.hidePopover()
    }
  }, [open, notes])

  return <div className="note-trigger" title=""
    onPointerEnter={e => { if (e.pointerType === 'mouse' && !e.buttons) setOpen(true) }}
    onPointerLeave={() => setOpen(false)}
    onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false) }}
    onPointerDown={e => e.stopPropagation()}>
    <button ref={button} type="button" aria-label="查看备注" aria-expanded={open}
      onFocus={e => { if (e.currentTarget.matches(':focus-visible')) setOpen(true) }}
      onClick={() => setOpen(false)}><StickyNote /></button>
    {open && <div ref={panel} className="note-preview" popover="manual"
      onClick={e => e.stopPropagation()} onKeyDown={e => e.stopPropagation()}>
      <textarea ref={text} aria-label="备注预览" rows={1} readOnly value={notes} />
    </div>}
  </div>
}
