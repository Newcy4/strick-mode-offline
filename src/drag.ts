import { useEffect, useRef, useState, type PointerEvent } from 'react'

type Target = { zone: string; date: string; before?: string }
type Drag<T> = { task: T; x: number; y: number; target?: Target }

function locate(x: number, y: number, id: string, group?: string): Target | undefined {
  const zone = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-zone]')
  if (!zone) return
  const cards = [...zone.querySelectorAll<HTMLElement>('[data-task], [data-sort-id]')]
  const before = cards.find(card => {
    if ((card.dataset.task ?? card.dataset.sortId) === id) return false
    // Clamp the insertion line to the dragged card's group in ordered lists.
    if (zone.dataset.date && group && card.dataset.group && group !== card.dataset.group) return group < card.dataset.group
    const box = card.getBoundingClientRect()
    return y < box.top + box.height / 2
  })
  return { zone: zone.dataset.zone!, date: zone.dataset.date!, before: before?.dataset.task ?? before?.dataset.sortId }
}

function scrollEdge(x: number, y: number) {
  const el = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-scroll]')
  if (!el) return
  const box = el.getBoundingClientRect()
  const delta = (p: number, min: number, max: number) =>
    p < min + 26 ? -7 : p > max - 26 ? 7 : 0
  const dx = delta(x, box.left, box.right)
  const dy = delta(y, box.top, box.bottom)
  if (dx || dy) return { el, dx, dy }
}

// Escape can end the drag long before the pointer is released. Ignore the
// resulting click, but never swallow a keyboard click or a new gesture.
export function blockReleaseClick() {
  function clear() {
    window.removeEventListener('pointerdown', clear, true)
    window.removeEventListener('click', block, true)
  }
  function block(event: MouseEvent) {
    if (!event.detail) return
    clear()
    event.stopPropagation()
  }
  window.addEventListener('pointerdown', clear, true)
  window.addEventListener('click', block, true)
}

export function useDrag<T extends { id: string }>(onMove: (task: T, date: string, before: string | undefined, zone: string) => void) {
  const [drag, setDrag] = useState<Drag<T>>()
  const cancel = useRef<(() => void) | null>(null)
  useEffect(() => () => cancel.current?.(), [])

  function start(event: PointerEvent<HTMLElement>, task: T) {
    if (event.button !== 0 || !event.isPrimary || cancel.current) return
    // Leave the title area available for scrolling long lists on touchscreens.
    if (event.pointerType === 'touch' && (event.target as Element).closest('.pool .card-title, .day .card-title, .detail .card-title')) return
    const card = event.currentTarget
    const { clientX, clientY, pointerId } = event
    let active = false
    let frame = 0
    let x = clientX
    let y = clientY

    let last: Drag<T> | undefined
    let edge: ReturnType<typeof scrollEdge>
    let entered = 0
    function follow() {
      // Wait for a deliberate hover so crossing the edge from the pool
      // doesn't slide a different day underneath the pointer.
      const next = scrollEdge(x, y)
      if (next?.el !== edge?.el || next?.dx !== edge?.dx || next?.dy !== edge?.dy) {
        entered = performance.now()
      }
      edge = next
      if (edge && performance.now() - entered > 220) edge.el.scrollBy(edge.dx, edge.dy)
      const target = locate(x, y, task.id, card.dataset.group)
      if (last?.x !== x || last.y !== y || last.target?.zone !== target?.zone || last.target?.before !== target?.before) {
        last = { task, x, y, target }
        setDrag(last)
      }
      frame = requestAnimationFrame(follow)
    }
    function move(e: globalThis.PointerEvent) {
      if (e.pointerId !== pointerId) return
      x = e.clientX
      y = e.clientY
      if (!active && Math.hypot(x - clientX, y - clientY) >= 5) {
        active = true
        card.setPointerCapture(pointerId)
        document.body.classList.add('dragging')
        follow()
      }
    }
    function escape(e: KeyboardEvent) {
      if (e.key === 'Escape') cleanup()
    }
    function cleanup() {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', drop)
      window.removeEventListener('pointercancel', cleanup)
      window.removeEventListener('blur', cleanup)
      window.removeEventListener('keydown', escape)
      cancel.current = null
      cancelAnimationFrame(frame)
      document.body.classList.remove('dragging')
      if (!active) return
      setDrag(undefined)
      blockReleaseClick()
    }
    function drop(e: globalThis.PointerEvent) {
      if (pointerId !== e.pointerId) return
      const target = active && locate(e.clientX, e.clientY, task.id, card.dataset.group)
      cleanup()
      if (target) onMove(task, target.date, target.before, target.zone)
    }
    cancel.current = cleanup
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', drop)
    window.addEventListener('pointercancel', cleanup)
    window.addEventListener('blur', cleanup)
    window.addEventListener('keydown', escape)
  }
  return { drag, start }
}
