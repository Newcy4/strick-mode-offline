import { latestTasks, priorCards } from '../planner'
import { weekOf, weekday } from './date'
import type { Category, Goal, Planner, Task } from './model'

export function examples(today: string): Task[] {
  const week = weekOf(today)
  const rows: [number, string, Category, number][] = [
    [-1, '整理旅行照片', 'life', 45],
    [-1, '阅读《设计心理学》', 'study', 30],
    [-1, '更新个人作品集', 'work', 60],
    [-1, '游泳训练', 'health', 45],
    [-1, '给绿植换盆', 'life', 20],
    [0, '周会准备', 'work', 30],
    [0, '英语听力', 'study', 20],
    [0, '慢跑 3 公里', 'health', 30],
    [1, '梳理产品需求', 'work', 60],
    [1, '界面设计', 'work', 90],
    [1, '力量训练', 'health', 45],
    [1, '读书笔记', 'study', 30],
    [2, '晨间拉伸', 'health', 15],
    [2, '项目评审', 'work', 60],
    [2, '采购食材', 'life', 30],
    [3, '学习 React', 'study', 45],
    [3, '整理设计稿', 'work', 60],
    [4, '项目复盘', 'work', 45],
    [4, '羽毛球', 'health', 60],
    [4, '和朋友聚餐', 'life', 90],
    [5, '公园骑行', 'health', 90],
    [5, '看一场电影', 'fun', 120],
    [6, '家庭大扫除', 'life', 60],
    [6, '每周回顾', 'study', 30],
  ]
  return rows.map(([day, title, category, minutes], i) => ({
    id: 'sample-' + i, title, category, minutes, date: week[day] || '',
    done: day >= 0 && (day < weekday(today) || (day === weekday(today) && rows[i - 1][0] !== day)),
    demo: true, notes: '',
  }))
}

export function withExamples(tasks: Task[]): Planner {
  const samples: [Goal, number[]][] = [
    [{ id: 'exercise', title: '坚持运动', cycle: 'week', target: 4, demo: true }, [3, 7, 10, 12, 18, 20]],
    [{ id: 'design', title: '完成产品设计', cycle: 'month', target: 5, demo: true }, [8, 9, 13, 16, 17]],
    [{ id: 'reading', title: '年度阅读计划', cycle: 'total', target: 12, manual: { value: 3, unit: '本' }, demo: true }, [1, 11]],
  ]
  const linked = tasks.map(task => {
    if (!task.demo) return task
    const sample = samples.find(([, ids]) => ids.some(n => task.id === 'sample-' + n))
    return sample ? { ...task, goalId: sample[0].id } : task
  })
  const goals = samples.map(([goal]) => goal).filter(g => linked.some(t => t.goalId === g.id))
  return { tasks: linked, goals, rules: [], skipped: [] }
}

export function withoutExamples(data: Planner): Planner {
  const byId = new Map(data.tasks.map(t => [t.id, t]))
  const keep = new Set(latestTasks(data.tasks).filter(t => !t.demo).flatMap(t => [...priorCards(t, byId), t]))
  const tasks = data.tasks.filter(t => keep.has(t))
  const goals = data.goals.filter(g => !g.demo || data.rules.some(r => r.template.goalId === g.id) || tasks.some(t => t.goalId === g.id))
    .map(g => g.demo ? { ...g, demo: false } : g)
  const trash = data.trash?.map(item => item.task.goalId && !goals.some(g => g.id === item.task.goalId)
    ? { ...item, task: { ...item.task, goalId: undefined } } : item)
  return { ...data, tasks, goals, trash }
}
