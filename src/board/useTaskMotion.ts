import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { Task } from '../domain/model'

// Capture only the affected day. Animate the slots so card hover and tick
// transitions keep working independently while the list changes order.
export function useTaskMotion() {
  const timers = useRef(new Map<string, number>())
  const [finishing, setFinishing] = useState<ReadonlySet<string>>(() => new Set())

  const clearTimers = useCallback(() => {
    for (const timer of timers.current.values()) window.clearTimeout(timer)
    timers.current.clear()
  }, [])
  useEffect(() => clearTimers, [clearTimers])
  const resetMotion = useCallback(() => {
    if (!timers.current.size) return
    clearTimers()
    setFinishing(new Set())
  }, [clearTimers])

  const snapshot = useRef<{ task: Task; positions: Map<HTMLElement, number> } | null>(null)

  useLayoutEffect(() => {
    if (!snapshot.current) return
    const { task, positions } = snapshot.current
    snapshot.current = null
    const offsets = [...positions].filter(([slot]) => slot.isConnected).map(([slot, top]) => ({
      slot, delta: top - slot.getBoundingClientRect().top,
    }))
    for (const { slot, delta } of offsets) {
      if (Math.abs(delta) < 1) continue
      const moving = slot.querySelector<HTMLElement>('[data-task]')?.dataset.task === task.id
      slot.animate({
        transform: ['translateY(' + delta + 'px)', 'translateY(0)'],
        zIndex: moving ? ['2', '2'] : ['1', '1'],
      }, {
        duration: 330, delay: task.done ? 50 : 160, easing: 'cubic-bezier(.22,.75,.25,1)', fill: 'backwards',
      })
    }
  })

  function captureMotion(task: Task, detail: boolean) {
    const list = detail ? document.querySelector('.detail-list') :
      document.querySelector(`.day-cell[data-date="${CSS.escape(task.date)}"]`)
    if (!list) return
    const positions = new Map<HTMLElement, number>()
    for (const slot of list.querySelectorAll<HTMLElement>('.slot')) {
      positions.set(slot, slot.getBoundingClientRect().top)
    }
    // A second click can reverse a move before the first animation ends.
    for (const slot of positions.keys()) slot.getAnimations().forEach(animation => animation.cancel())
    snapshot.current = { task, positions }
  }

  function animateCompletion(task: Task, options: { detail: boolean; reorder: boolean; leaving: boolean }) {
    const { id } = task
    const { detail, reorder, leaving } = options
    const animate = !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (animate && reorder) captureMotion(task, detail)

    // A rapid second click replaces or cancels this card's pending exit.
    const pending = timers.current
    window.clearTimeout(pending.get(id))
    if (animate && leaving && !task.done) {
      pending.set(id, window.setTimeout(() => {
        pending.delete(id)
        setFinishing(new Set(pending.keys()))
      }, 420))
    } else if (!pending.delete(id)) return
    setFinishing(new Set(pending.keys()))
  }

  return { finishing, animateCompletion, resetMotion }
}
