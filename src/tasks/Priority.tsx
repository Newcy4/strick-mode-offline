import { Flag } from 'lucide-react'
import type { PointerEvent } from 'react'
import { priorityNames, type Priority } from '../domain/model'

const options = Object.keys(priorityNames) as Priority[]

export function PriorityDot({ priority }: { priority?: Priority }) {
  if (!priority) return null
  const label = priorityNames[priority]
  return <span className="priority-dot" data-priority={priority} role="img" aria-label={label} title={label} />
}

export function PriorityPicker({ value, change }: { value?: Priority; change: (value?: Priority) => void }) {
  return <div className="field priority-picker" role="group" aria-label="优先级">
    <strong><Flag />优先级</strong>
    <div className="choices">
      {options.map(id => <button key={id} type="button" aria-pressed={id === value}
        onClick={() => change(id === value ? undefined : id)}>
        <span className="priority-dot" data-priority={id} aria-hidden="true" />
        {priorityNames[id]}
      </button>)}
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
