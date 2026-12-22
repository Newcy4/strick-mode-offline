const builtins = { work: '工作', study: '学习', health: '运动', life: '生活', fun: '娱乐' }
export const tones = { health: '薄荷绿', teal: '湖蓝', work: '蓝色', study: '紫色', fun: '粉色', coral: '珊瑚红', life: '橙色', gold: '黄色' }
export type Tone = keyof typeof tones
type Builtin = keyof typeof builtins
export type CustomCategory = { id: `custom-${string}`; label: string; tone: Tone }
export type Category = Builtin | CustomCategory['id']
export type CategoryOption = { id: Category; label: string; tone: Tone }

const defaults = (Object.keys(builtins) as Builtin[]).map(id => ({ id, label: builtins[id], tone: id }))
export type CategoryConfig = { customCategories?: CustomCategory[]; categoryOrder?: Category[] }

export function categoryOptions({ customCategories = [], categoryOrder }: CategoryConfig): CategoryOption[] {
  const options = [...defaults, ...customCategories]
  if (!Array.isArray(categoryOrder)) return options
  // Ignore removed IDs and append newly created categories in creation order.
  const rank = new Map(categoryOrder.map((id, i) => [id, i]))
  return options.sort((a, b) => (rank.get(a.id) ?? rank.size) - (rank.get(b.id) ?? rank.size))
}
