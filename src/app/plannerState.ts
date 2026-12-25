import type { Planner } from '../domain/model'
import { historyAfterEmpty, pruneTrash } from '../domain/trash'

export type PlannerState = {
  stored: Planner
  history: Planner[]
  canPersist: boolean
}

const historyLimit = 40

// A fresh load or another tab's snapshot starts a new undo history.
// A failed read must never let the empty fallback overwrite local data.
export function plannerState(snapshot: Planner | null): PlannerState {
  return {
    stored: snapshot ?? { tasks: [], goals: [], rules: [], skipped: [] },
    history: [],
    canPersist: snapshot !== null,
  }
}

export function commitSnapshot(state: PlannerState, next: Planner): PlannerState {
  if (next === state.stored) return state
  const history = [...state.history.slice(1 - historyLimit), state.stored]
  return { ...state, stored: pruneTrash(next), history }
}

export function undoSnapshot(state: PlannerState): PlannerState {
  const last = state.history.at(-1)
  if (!last) return state
  return { ...state, stored: pruneTrash(last), history: state.history.slice(0, -1) }
}

export function pruneSnapshot(state: PlannerState): PlannerState {
  const stored = pruneTrash(state.stored)
  return stored === state.stored ? state : { ...state, stored }
}

// Unlike normal edits, both operations must succeed on disk before changing
// the live snapshot or invalidating any undo history.
type Write = (snapshot: Planner) => boolean

export function importSnapshot(state: PlannerState, data: Planner, write: Write) {
  const stored = pruneTrash(data)
  return write(stored) ? plannerState(stored) : state
}

export function emptyBin(state: PlannerState, write: Write): PlannerState {
  const { stored, history, canPersist } = state
  if (!canPersist || !stored.trash?.length) return state
  const next = { ...stored, trash: [] }
  if (!write(next)) return state
  return { stored: next, history: historyAfterEmpty(history, stored.trash), canPersist }
}
