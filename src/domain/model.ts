export const builtins = { work: '工作', study: '学习', health: '运动', life: '生活', fun: '娱乐' }
export const tones = { health: '薄荷绿', teal: '湖蓝', work: '蓝色', study: '紫色', fun: '粉色', coral: '珊瑚红', life: '橙色', gold: '黄色' }
export type Tone = keyof typeof tones
export type Builtin = keyof typeof builtins
export type CustomCategory = { id: `custom-${string}`; label: string; tone: Tone }
export type Category = Builtin | CustomCategory['id']
export type CategoryConfig = { customCategories?: CustomCategory[]; categoryOrder?: Category[] }

export const priorityNames = { important: '重要', urgent: '紧急', 'important-urgent': '重要且紧急' }
export type Priority = keyof typeof priorityNames
export type ActualTime = { start: string; end: string; nextDay: boolean }
export type PlanRecord = { at: number; reason: string }

export type Task = {
  id: string
  title: string
  category: Category
  priority?: Priority
  minutes: number
  plannedStart?: string
  actual?: ActualTime
  date: string // An empty date means the task is in the unscheduled pool.
  previousId?: string // The preceding, read-only card in this deferral chain.
  deferral?: PlanRecord // Describes the move from previousId to this card.
  cancellation?: PlanRecord
  done: boolean
  notes: string
  goalId?: string
  repeat?: { id: string; week: string; slot: number; adjusted?: boolean }
  demo?: boolean
}

export type WeeklyRule = {
  id: string
  start: string // Mondays, end exclusive. Revisions share the same series ID.
  end?: string
  stopOn?: string // First excluded local date, independent of Monday-based revisions.
  schedule: { count: number } | { days: number[] }
  template: Pick<Task, 'title' | 'minutes' | 'plannedStart' | 'category' | 'priority' | 'goalId' | 'notes'>
}

export type DeletedTask = {
  id: string
  deletedAt: number
  task: Task
  index: number
  previousDate?: string
}

export const cycleNames = { week: '每周', month: '每月', total: '长期' }
export type Cycle = keyof typeof cycleNames
export type GoalIcon = { emoji?: string; tone: Tone }
export type Goal = {
  icon?: GoalIcon
  id: string
  title: string
  cycle: Cycle
  target: number
  // Only manual goals store a value. Task counts are always derived.
  manual?: { value: number; unit: string }
  demo?: boolean
}

export type Planner = CategoryConfig & {
  tasks: Task[]
  trash?: DeletedTask[]
  rules: WeeklyRule[]
  skipped: string[]
  goals: Goal[] // The first goal is pinned on the board.
}
