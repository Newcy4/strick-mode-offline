import { builtins, type Builtin, type Category, type CategoryConfig, type Tone } from './domain/model'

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
