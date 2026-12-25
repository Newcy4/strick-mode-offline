import { useEffect, useMemo, useState } from 'react'
import { parseJson } from '../lib/json'

export function usePreference<T extends string>(key: string, fallback: T, valid: (value: string) => boolean) {
  function read(): T {
    try {
      const saved = localStorage.getItem(key)
      if (saved && valid(saved)) return saved as T
    } catch { /* Keep the default when browser storage is unavailable. */ }
    return fallback
  }
  const [value, setValue] = useState(read)
  const [unsaved, setUnsaved] = useState(false)
  useEffect(() => {
    function sync(event: StorageEvent) {
      if (event.key !== key && event.key !== null) return
      setValue(read())
      setUnsaved(false)
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [key])

  function choose(next: T) {
    setValue(next)
    try {
      localStorage.setItem(key, next)
      setUnsaved(false)
    } catch { setUnsaved(true) }
  }
  return { value, choose, unsaved }
}

export function useJsonPreference<T>(key: string, fallback: T, valid: (value: unknown) => value is T) {
  const { value, choose, unsaved } = usePreference<string>(key, '', () => true)
  return {
    value: useMemo(() => parseJson(value, fallback, valid), [value, fallback, valid]),
    choose: (next: T) => choose(JSON.stringify(next)),
    unsaved,
  }
}

export function useTaskOrder() {
  const { value, choose, unsaved } = usePreference<'manual' | 'pending'>(
    'strick-mode.order', 'pending', id => id === 'pending' || id === 'manual',
  )
  return { pendingFirst: value === 'pending', toggle: () => choose(value === 'pending' ? 'manual' : 'pending'), unsaved }
}
