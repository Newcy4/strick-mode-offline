import type { Goal } from '../domain/model'
import type { goalStats } from '../domain/goals'

type Stats = ReturnType<typeof goalStats>
export function GoalMeter({ goal, stats }: { goal: Goal; stats: Stats }) {
  return <span className="goal-meter">
    <span className="track"><span style={{ width: stats.percent + '%' }} /></span>
    <span>{stats.value} / {goal.target} {stats.unit}</span>
  </span>
}
