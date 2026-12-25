import { useEffect, useLayoutEffect, useRef } from 'react'

type Shortcuts = {
  disabled: boolean
  undo: () => void
  closeDrawer: () => void
  add: () => void
  today: () => void
}

export function useBoardShortcuts(shortcuts: Shortcuts) {
  const latest = useRef(shortcuts)
  useLayoutEffect(() => { latest.current = shortcuts }, [shortcuts])
  useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      if (e.target instanceof Element && e.target.closest('dialog')) return
      const { disabled, undo, closeDrawer, add, today } = latest.current
      if (disabled || e.isComposing) return
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault()
        undo()
      } else if (!e.metaKey && !e.ctrlKey && !e.altKey) {
        if (e.key === 'Escape') closeDrawer()
        if (e.key.toLowerCase() === 'n') { e.preventDefault(); add() }
        if (e.key.toLowerCase() === 't') today()
      }
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [])
}
