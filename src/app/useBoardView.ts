import { useEffect, useState } from 'react'
import type { View } from '../domain/planner'

function useMedia(query: string) {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches)
  useEffect(() => {
    const media = window.matchMedia(query)
    const update = () => setMatches(media.matches)
    update()
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [query])
  return matches
}

export function useBoardView() {
  const canSplit = useMedia('(min-width: 1024px) and (orientation: landscape)')
  const narrow = useMedia('(max-width: 1120px)')
  const compact = useMedia('(max-width: 1519px)')
  // Keep a manual selection through resizes. A new page starts in the widest available view.
  const [selected, setView] = useState<View>('split')
  const view = selected === 'split' && !canSplit ? 'week' : selected
  const drawerMode = narrow || (view === 'split' && compact)
  return { view, setView, canSplit, drawerMode }
}
