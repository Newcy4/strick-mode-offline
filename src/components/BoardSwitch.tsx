import type { ReactNode } from 'react'

type Props = {
  checked: boolean
  toggle: () => void
  label?: string
  children: ReactNode
}

export function BoardSwitch({ checked, toggle, label, children }: Props) {
  return <button className="board-switch" role="switch" aria-checked={checked} aria-label={label} onClick={toggle}>
    {children}
  </button>
}
