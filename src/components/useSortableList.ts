import type { KeyboardEvent } from 'react'
import { useDrag } from '../drag'
import { reorder } from './reorder'

function locateRow(x: number, y: number, item: { id: string }) {
  const zone = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-zone]')
  if (!zone) return
  const rows = [...zone.querySelectorAll<HTMLElement>('[data-sort-id]')]
  const before = rows.find(row => {
    if (row.dataset.sortId === item.id) return false
    const box = row.getBoundingClientRect()
    return y < box.top + box.height / 2
  })
  return { zone: zone.dataset.zone!, before: before?.dataset.sortId }
}

export function useSortableList<T extends { id: string }>(
  items: T[], change: (ordered: T[]) => void, zone?: string,
) {
  function move(id: string, destination: number | string | undefined) {
    const next = reorder(items, id, destination)
    if (next) change(next)
  }

  // Two schedule lists can be open at once. Ignore drops in the other list.
  const { drag, start } = useDrag(locateRow, (item: T, target) => {
    if (zone === undefined || target.zone === zone) move(item.id, target.before)
  })
  const target = zone === undefined || drag?.target?.zone === zone ? drag?.target : undefined

  function onKeyDown(event: KeyboardEvent, index: number) {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
    event.preventDefault()
    move(items[index].id, index + (event.key === 'ArrowUp' ? -1 : 1))
  }
  return { drag, target, start, onKeyDown }
}
