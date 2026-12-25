import type { PointerEvent } from 'react'
import type { TaskTarget } from './taskDrop'
import { dayMinutes } from '../domain/date'
import type { Task } from '../domain/model'
import { useDrag } from '../components/drag'
import type { Gesture } from '../domain/timeline'

export function minuteAt(grid: HTMLElement, y: number) {
  const rect = grid.getBoundingClientRect()
  return (y - rect.top) / rect.height * dayMinutes
}

function locate(x: number, y: number, task: Task, source: HTMLElement, gesture?: Gesture): TaskTarget | undefined {
  const zone = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-zone]')
  if (!zone) return
  if (task.done && (zone.dataset.zone === 'timeline' || zone.dataset.zone === 'untimed')) return
  if (zone.dataset.zone === 'timeline') {
    return { zone: 'timeline', date: zone.dataset.date!, minute: minuteAt(zone, y) }
  }
  if (gesture && gesture.kind !== 'move') return
  if (zone.dataset.zone === 'untimed') return { zone: 'untimed', date: zone.dataset.date! }
  const group = source.dataset.group
  const cards = [...zone.querySelectorAll<HTMLElement>('[data-task]')]
  const before = cards.find(card => {
    if (card.dataset.task === task.id) return false
    // Clamp the insertion line to the dragged card's group in ordered lists.
    if (zone.dataset.date && group && card.dataset.group && group !== card.dataset.group) return group < card.dataset.group
    const box = card.getBoundingClientRect()
    return y < box.top + box.height / 2
  })
  return { zone: zone.dataset.zone!, date: zone.dataset.date!, before: before?.dataset.task }
}

export function useTaskDrag(onMove: (task: Task, target: TaskTarget, gesture?: Gesture) => void) {
  const { drag, start } = useDrag(locate, onMove)
  function begin(event: PointerEvent<HTMLElement>, task: Task, gesture?: Gesture) {
    const card = event.currentTarget
    const hold = !!gesture || card.hasAttribute('data-task')
    // Titles remain a scroll-only surface, except on compact month cards.
    if (event.pointerType === 'touch' && hold && !card.classList.contains('month') &&
        (event.target as Element).closest('.card-title')) return
    start(event, task, gesture, hold)
  }
  return { drag, start: begin }
}
