import { categoryInUse, removeCategory, saveCategory } from '../domain/categories'
import {
  addGoal, advanceGoal, pinGoal, removeGoal, reorderGoals, setGoalIcon,
  setGoalLinks, updateGoal,
} from '../domain/goals'
import type { Planner } from '../domain/model'
import type { CategoryActions } from '../editor/CategorySettings'
import type { GoalActions } from '../goals/GoalPanel'

type Commit = (next: Planner, text: string) => void

// Goal operations include projected occurrences. Category management edits the
// stored collections only, without materializing repeats for the visible week.
export function goalActions(projected: Planner, cursor: string, commit: Commit): GoalActions {
  return {
    save: (goal, creating) => creating
      ? commit(addGoal(projected, goal), '已新建并置顶目标')
      : commit(updateGoal(projected, goal), '已更新目标'),
    remove: id => {
      const next = removeGoal(projected, id)
      commit(next, '目标已删除，任务已保留')
      return next.goals[0]?.id ?? ''
    },
    icon: (id, icon) => commit(setGoalIcon(projected, id, icon), '已更新目标图标'),
    advance: id => commit(advanceGoal(projected, id), '已更新目标'),
    pin: id => commit(pinGoal(projected, id), '已置顶目标'),
    reorder: ids => commit(reorderGoals(projected, ids), '已调整目标顺序'),
    link: (id, selected) => commit(setGoalLinks(projected, id, cursor, selected), '已更新关联任务'),
  }
}

export function categoryActions(stored: Planner, commit: Commit): CategoryActions {
  return {
    inUse: id => categoryInUse(stored, id),
    reorder: categoryOrder => commit({ ...stored, categoryOrder }, '已更新分类'),
    save: item => commit(saveCategory(stored, item), '已更新分类'),
    remove: (id, destination) => {
      const next = removeCategory(stored, id, destination)
      if (next === stored) return false
      commit(next, '已更新分类')
      return true
    },
  }
}
