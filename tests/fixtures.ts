import type { Planner, Task, WeeklyRule } from '../src/domain/model'

export const monday = '2026-12-28'
export const task = (id: string, patch: Partial<Task> = {}): Task => ({
  id, title: id, date: monday, category: 'work', minutes: 30, done: false, notes: '', ...patch,
})
export const board = (...tasks: Task[]): Planner => ({ tasks, goals: [], rules: [], skipped: [] })
export const rule: WeeklyRule = {
  id: 'series', start: monday, schedule: { days: [0] },
  template: { title: '复盘', category: 'work', minutes: 30, notes: '' },
}
