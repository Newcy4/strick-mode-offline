import type { Planner, WeeklyRule } from './model'

type References = Pick<WeeklyRule['template'], 'category' | 'goalId'>

// A deletion applies to every reference, including historical cards and future
// revisions. It must not count as a personal adjustment of a recurring task.
export function replaceReferences(data: Planner, matches: (item: References) => boolean, patch: Partial<References>) {
  return {
    tasks: data.tasks.map(task => matches(task) ? { ...task, ...patch } : task),
    rules: data.rules.map(rule => matches(rule.template)
      ? { ...rule, template: { ...rule.template, ...patch } } : rule),
    trash: data.trash?.map(item => matches(item.task)
      ? { ...item, task: { ...item.task, ...patch } } : item),
  }
}
