import { categoryOptions } from '../domain/categories'
import { dateKey } from '../domain/date'
import { examples, withExamples } from '../domain/examples'
import { cycleNames, tones, type Planner, type WeeklyRule } from '../domain/model'
import { expandHistory, validPlanRecords, validPriority } from '../domain/planner'
import { pruneTrash } from '../domain/trash'

const storageKey = 'strick-mode.planner.v3'

type PlannerSource = Pick<Storage, 'getItem'>

// Recovery must read the exact same source as startup, even if parsing fails.
function readSource(storage: PlannerSource) {
  const stored = storage.getItem(storageKey) ?? storage.getItem('strick-mode.planner.v2')
  if (stored !== null) return { json: stored, legacy: false } as const
  return { json: storage.getItem('strick-mode.tasks.v1'), legacy: true } as const
}

export function rawPlanner(source?: PlannerSource) {
  return readSource(source ?? localStorage).json
}

// Keep the original key untouched so the first version can still be opened.
export function readPlanner(source?: PlannerSource): Planner | null {
  try {
    const { json, legacy } = readSource(source ?? localStorage)
    const data: Planner = !legacy ? JSON.parse(json) :
      withExamples(json ? JSON.parse(json) : examples(dateKey()))
    data.rules ??= []
    data.skipped ??= []
    if (data.customCategories && (!Array.isArray(data.customCategories) ||
        !data.customCategories.every(c => c.id.startsWith('custom-') && c.label && Object.hasOwn(tones, c.tone)))) return null
    const categories = categoryOptions(data).map(c => c.id)
    const validTemplate = (t: WeeklyRule['template']) => categories.includes(t.category) && validPriority(t.priority)
    if (data.trash !== undefined && (!Array.isArray(data.trash) || !data.trash.every(item =>
      typeof item.id === 'string' && Number.isSafeInteger(item.deletedAt) && Number.isSafeInteger(item.index) &&
      typeof item.task.title === 'string' && typeof item.task.date === 'string' && validTemplate(item.task) && validPlanRecords(item.task)))) return null
    if (Array.isArray(data.skipped) && Array.isArray(data.rules) && data.rules.every(r => validTemplate(r.template) && !('deferral' in r.template || 'cancellation' in r.template)) &&
        Array.isArray(data.tasks) && data.tasks.every(t => validTemplate(t) && validPlanRecords(t) && typeof t.date === 'string') &&
        Array.isArray(data.goals) && data.goals.every(g => g.title && g.target > 0 && g.cycle in cycleNames)) {
      data.tasks = expandHistory(data.tasks)
      return pruneTrash(data)
    }
  } catch { /* Never replace unreadable data. */ }
  return null
}

// Accessing localStorage itself can throw. Keep it inside the try block.
// Explicit replacement must attempt a write even when the contents match.
export function writePlanner(data: Planner, mode: 'replace' | 'ifChanged', target?: Pick<Storage, 'getItem' | 'setItem'>) {
  try {
    const storage = target ?? localStorage
    const json = JSON.stringify(data)
    if (mode === 'replace' || storage.getItem(storageKey) !== json) storage.setItem(storageKey, json)
    return true
  } catch {
    return false
  }
}

export function subscribePlanner(receive: (data: Planner) => void) {
  function sync(event: StorageEvent) {
    if (event.key !== storageKey || event.newValue === null) return
    const latest = readPlanner()
    if (latest) receive(latest)
  }
  window.addEventListener('storage', sync)
  return () => window.removeEventListener('storage', sync)
}
