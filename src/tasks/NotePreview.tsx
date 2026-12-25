import { centerPreview, showPreview } from '../components/preview'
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
    const cleanup = showPreview(box, () => setOpen(false), area)
    const below = innerHeight - anchor.bottom
    const above = anchor.top
    area.style.height = 'auto'
    // Measure without the scrollbar. Engines round fractional line heights differently.
    area.style.overflowY = 'hidden'
    const limit = Math.min(220, Math.max(above, below) - 16)
    area.style.height = Math.min(area.scrollHeight + 1, limit) + 'px'
    if (area.scrollHeight > area.clientHeight) area.style.overflowY = 'auto'
    const { height } = centerPreview(box, anchor)
    const up = below < height + 8 && above > below
    box.style.top = (up ? anchor.top - height + 2 : anchor.bottom - 2) + 'px'
    box.classList.toggle('above', up)

    return cleanup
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
