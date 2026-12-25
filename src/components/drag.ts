import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react'

type Hit = { zone: string; before?: string; minute?: number }
type Drag<T, Target, Gesture> = {
  task: T
  target?: Target
  gesture?: Gesture
  ghostRef: (element: HTMLDivElement | null) => void
}

const holdMs = 500
const touchSlop = 8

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

export function useDrag<T, Target extends Hit, Gesture = never>(
  locate: (x: number, y: number, task: T, card: HTMLElement, gesture?: Gesture) => Target | undefined,
  onMove: (task: T, target: Target, gesture?: Gesture) => void,
) {
  const [drag, setDrag] = useState<Drag<T, Target, Gesture>>()
  const dropHandler = useRef(onMove)
  useLayoutEffect(() => { dropHandler.current = onMove }, [onMove])
  const cancel = useRef<(() => void) | null>(null)
  useEffect(() => () => cancel.current?.(), [])

  function start(event: PointerEvent<HTMLElement>, task: T, gesture?: Gesture, holdForTouch = false) {
    if (event.button !== 0 || !event.isPrimary || cancel.current) return
    const card = event.currentTarget
    const waitForHold = event.pointerType === 'touch' && holdForTouch
    const { clientX, clientY, pointerId } = event
    let active = false
    let moved = false
    let hold: number | undefined
    let frame = 0
    let x = clientX
    let y = clientY

    // Only a changed drop target affects the board. Keep pointer coordinates
    // local to the gesture and position the ghost again if it remounts.
    let ghost: HTMLDivElement | null = null
    function positionGhost() {
      if (!ghost) return
      ghost.style.left = x + 'px'
      ghost.style.top = y + 'px'
    }
    function ghostRef(element: HTMLDivElement | null) {
      ghost = element
      positionGhost()
    }
    let last: Drag<T, Target, Gesture> | undefined
    let edge: ReturnType<typeof scrollEdge>
    let entered = 0
    const targetAt = (x: number, y: number) => locate(x, y, task, card, gesture)
    function follow() {
      // Wait for a deliberate hover so crossing the edge from the pool
      // doesn't slide a different day underneath the pointer.
      const next = moved ? scrollEdge(x, y) : undefined
      if (next?.el !== edge?.el || next?.dx !== edge?.dx || next?.dy !== edge?.dy) {
        entered = performance.now()
      }
      edge = next
      if (edge && performance.now() - entered > 220) edge.el.scrollBy(edge.dx, edge.dy)
      const target = moved || gesture ? targetAt(x, y) : undefined
      if (!last || last.target?.zone !== target?.zone ||
        last.target?.before !== target?.before || last.target?.minute !== target?.minute) {
        last = { task, target, gesture, ghostRef }
        setDrag(last)
      }
      frame = requestAnimationFrame(follow)
    }
    function activate() {
      active = true
      card.setPointerCapture(pointerId)
      document.body.classList.add('dragging')
      follow()
    }
    // Keep native panning until the hold succeeds. Changing touch-action
    // mid-gesture would be too late to keep the browser from cancelling it.
    function preventPan(e: TouchEvent) {
      if (active && e.cancelable) e.preventDefault()
    }
    function move(e: globalThis.PointerEvent) {
      if (e.pointerId !== pointerId) return
      x = e.clientX
      y = e.clientY
      positionGhost()
      if (moved || Math.hypot(x - clientX, y - clientY) < (waitForHold ? touchSlop : 5)) return
      moved = true
      if (!active && waitForHold) {
        cleanup()
        blockReleaseClick()
      } else if (!active) {
        activate()
      }
    }
    function escape(e: KeyboardEvent) {
      if (e.key === 'Escape') cleanup()
    }
    function cleanup() {
      window.clearTimeout(hold)
      card.removeEventListener('touchmove', preventPan)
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
      const target = active && moved && targetAt(e.clientX, e.clientY)
      cleanup()
      if (target) dropHandler.current(task, target, gesture)
    }
    cancel.current = cleanup
    if (waitForHold) {
      card.addEventListener('touchmove', preventPan, { passive: false })
      hold = window.setTimeout(activate, holdMs)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', drop)
    window.addEventListener('pointercancel', cleanup)
    window.addEventListener('blur', cleanup)
    window.addEventListener('keydown', escape)
  }
  return { drag, start }
}
