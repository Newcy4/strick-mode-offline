import { useCallback, useEffect, useState } from 'react'
import type { Planner } from '../domain/model'
import { readPlanner, subscribePlanner, writePlanner } from '../storage/plannerStorage'
import { commitSnapshot, emptyBin, importSnapshot, plannerState, pruneSnapshot, undoSnapshot } from './plannerState'

const replace = (data: Planner) => writePlanner(data, 'replace')

export function usePlanner(onExternal: (data: Planner) => void) {
  const [state, setState] = useState(() => plannerState(readPlanner()))
  const { stored, history, canPersist } = state
  const [storageError, setStorageError] = useState(!canPersist)

  useEffect(() => {
    if (canPersist) setStorageError(!writePlanner(stored, 'ifChanged'))
  }, [stored, canPersist])

  useEffect(() => subscribePlanner(data => {
    setState(plannerState(data))
    onExternal(data)
  }), [onExternal])

  const prune = useCallback(() => setState(pruneSnapshot), [])

  function restore(data: Planner) {
    const next = importSnapshot(state, data, replace)
    if (next === state) return false
    setState(next)
    setStorageError(false)
    return true
  }

  function emptyTrash() {
    const next = emptyBin(state, replace)
    if (next === state) return false
    setState(next)
    return true
  }

  return {
    stored, storageError, unreadable: !canPersist, canUndo: history.length > 0,
    commit: (next: Planner) => setState(current => commitSnapshot(current, next)),
    undo: () => setState(undoSnapshot),
    prune, restore, emptyTrash,
  }
}
