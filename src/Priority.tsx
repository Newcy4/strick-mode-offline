import { Check, Flag } from 'lucide-react'
import type { PointerEvent } from 'react'
import { priorityNames, type Priority } from './planner'

const options = [undefined, ...Object.keys(priorityNames) as Priority[]]

export function PriorityPicker({ value, change }: { value?: Priority; change: (value?: Priority) => void }) {
  return <div className="field priority-picker" role="group" aria-label="优先级">
    <strong><Flag />优先级</strong>
    <div className="choices">
      {options.map(id => {
        const selected = id === value
        return <button key={id ?? 'normal'} type="button" aria-pressed={selected} onClick={() => change(id)}>
          {selected ? <Check /> : id && <span data-priority={id} aria-hidden="true" />}
          {id ? priorityNames[id] : '普通'}
        </button>
      })}
    </div>
  </div>
}

// Move just the reflected light, keeping the text and hit targets still.
function reflect(e: PointerEvent<HTMLElement>) {
  if (e.pointerType !== 'mouse' || e.buttons) return
  const box = e.currentTarget.getBoundingClientRect()
  const x = (e.clientX - box.left) / box.width
  const y = (e.clientY - box.top) / box.height
  e.currentTarget.style.setProperty('--reflection', (90 - x * 66 - y * 14) + '%')
}

function resetLight(e: PointerEvent<HTMLElement>) {
  e.currentTarget.style.removeProperty('--reflection')
}

export function prioritySurface(priority?: Priority) {
  if (!priority) return
  return { 'data-priority': priority, onPointerMove: reflect, onPointerLeave: resetLight }
}
