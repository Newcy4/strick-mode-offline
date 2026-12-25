import { replaceReferences } from './domain/references'
import { builtins, type Builtin, type Category, type CategoryConfig, type CustomCategory, type Planner, type Tone } from './domain/model'

export type CategoryOption = { id: Category; label: string; tone: Tone }

const defaults = (Object.keys(builtins) as Builtin[]).map(id => ({ id, label: builtins[id], tone: id }))

export function categoryOptions({ customCategories = [], categoryOrder }: CategoryConfig): CategoryOption[] {
  const options = [...defaults, ...customCategories]
  if (!Array.isArray(categoryOrder)) return options
  // Ignore removed IDs and append newly created categories in creation order.
  const rank = new Map(categoryOrder.map((id, i) => [id, i]))
  return options.sort((a, b) => (rank.get(a.id) ?? rank.size) - (rank.get(b.id) ?? rank.size))
}

export function findCategory(options: CategoryOption[], id: string | undefined) {
  return options.find(option => option.id === id)
}

export function saveCategory(data: Planner, category: CustomCategory): Planner {
  const custom = data.customCategories ?? []
  const customCategories = custom.some(c => c.id === category.id)
    ? custom.map(c => c.id === category.id ? { ...c, ...category } : c)
    : [...custom, category]
  return { ...data, customCategories }
}

export function categoryInUse(data: Planner, id: Category) {
  return data.tasks.some(t => t.category === id) || !!data.trash?.some(item => item.task.category === id) ||
    data.rules.some(r => r.template.category === id)
}

export function removeCategory(data: Planner, id: CustomCategory['id'], destination?: Category): Planner {
  const custom = data.customCategories
  if (!custom?.some(c => c.id === id)) return data
  const categoryOrder = categoryOptions(data).filter(option => option.id !== id).map(option => option.id)
  if (destination ? !categoryOrder.includes(destination) : categoryInUse(data, id)) return data
  return {
    ...data, categoryOrder, customCategories: custom.filter(c => c.id !== id),
    ...replaceReferences(data, item => item.category === id, { category: destination ?? 'work' }),
  }
}
