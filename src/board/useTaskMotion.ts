import { useLayoutEffect, useRef } from 'react'
import type { Task } from '../domain/model'

// Capture only the affected day. Animate the slots so card hover and tick
// transitions keep working independently while the list changes order.
export function useTaskMotion() {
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

  return (task: Task, detail: boolean) => {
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
}
