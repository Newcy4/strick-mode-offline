import { useState } from 'react'
import { ArrowUpRight, CalendarDays, Check, ChevronLeft, ChevronRight, Clock3 } from 'lucide-react'
import { GoalSymbol } from './GoalIcon'
import { ProgressRing } from './Calendar'
import { Dialog } from './Dialog'
import type { Planner } from './goals'
import { addDays, dayNumber, duration, monthNumber, monthStart, monthTitle, taskMinutes, weekdays, type View } from './planner'
import { report, type Group } from './report'

type CategoryGroups = ReturnType<typeof report>['byCategory']

type Props = {
  data: Planner
  cursor: string
  today: string
  view: View
  close: () => void
  openDay: (date: string) => void
}

const shortDate = (date: string) => monthNumber(date) + '/' + dayNumber(date)
const compactTime = (value: number) => duration(value).replaceAll(' ', '')

type ChartProps = { items: Group[]; select: (id: string) => void }

function DailyChart({ items, select, today }: ChartProps & { today: string }) {
  const [hover, setHover] = useState('')
  const active = items.find(day => day.id === hover)
  const max = Math.max(1, ...items.map(day => day.total))
  const weekly = items.length === 7
  return <section className="stat-chart">
    <div className="stat-heading">
      <h3>每日进度</h3>
      {active ? <span>{shortDate(active.id)}　已完成 {active.done} / {active.total} 项</span> :
        <span className="stat-legend"><i />已完成<i />待完成</span>}
    </div>
    <div className={'stat-days' + (weekly ? '' : ' stat-month')}>
      {items.map((day, index) => {
        const label = weekly ? '周' + weekdays[index] : dayNumber(day.id)
        return <button key={day.id} aria-label={day.title + '，已完成 ' + day.done + ' / ' + day.total + ' 项'}
          aria-current={day.id === today ? 'date' : undefined} aria-disabled={!day.total}
          onMouseEnter={() => setHover(day.id)} onMouseLeave={() => setHover('')}
          onFocus={() => setHover(day.id)} onBlur={() => setHover('')}
          tabIndex={day.total ? 0 : -1} onClick={() => day.total && select(day.id)}>
          <span className="stat-bar" style={{ height: day.total / max * 100 + '%' }}>
            {weekly && day.total > 0 && <b>{day.total}</b>}
            <i style={{ height: day.percent + '%' }} />
          </span>
          <span className="stat-day-label">{weekly || index === 0 || (index + 1) % 5 === 0 ? label : ''}</span>
        </button>
      })}
    </div>
  </section>
}

function CategoryChart({ items, select }: { items: CategoryGroups; select: (id: string) => void }) {
  const [byTime, setByTime] = useState(false)
  const [hover, setHover] = useState('')
  const values = items.map(g => byTime ? g.minutes : g.total)
  const total = values.reduce((sum, n) => sum + n, 0)
  const focus = total ? items.findIndex(g => g.id === hover) : -1
  const shares = values.map(n => total ? n / total * 100 : 0)
  const hours = byTime && total >= 60
  const amount = hours ? +(total / 60).toFixed(1) : total
  const unit = !byTime ? '项任务' : hours ? '小时' : '分钟'
  return <section className="stat-chart">
    <div className="stat-heading"><h3>分类分布</h3>
      <div className="view-switch">
        <button aria-pressed={!byTime} onClick={() => setByTime(false)}>任务数</button>
        <button aria-pressed={byTime} onClick={() => setByTime(true)}>用时</button>
      </div>
    </div>
    <div className="stat-distribution">
      <div className="stat-donut" aria-hidden="true">
        <svg viewBox="0 0 100 100">
          {!total && <circle cx="50" cy="50" r="43" stroke="var(--line)" />}
          {items.map(({ id, tone }, i) => {
            const share = shares[i]
            const gap = share === 100 ? 0 : Math.min(0.85, share / 3)
            return share > 0 && <circle key={id} className={tone} cx="50" cy="50" r="43" pathLength="100"
              stroke="var(--dot)" strokeDasharray={(share - gap) + ' 100'}
              strokeDashoffset={-shares.slice(0, i).reduce((sum, n) => sum + n, 0)}
              opacity={focus === -1 || i === focus ? 1 : .3} />
          })}
        </svg>
        <div><b>{focus >= 0 ? Math.round(shares[focus]) + '%' : amount || '—'}</b>
          <span>{focus >= 0 ? items[focus].title : total ? unit : '未估时'}</span></div>
      </div>
      <div className="stat-categories">
        {items.map((g, i) => <button className={g.tone} title={g.title} key={g.id} disabled={!g.total} onClick={() => select(g.id)}
          onMouseEnter={() => setHover(g.id)} onMouseLeave={() => setHover('')}
          onFocus={() => setHover(g.id)} onBlur={() => setHover('')}>
          <i /><span>{g.title}</span><b>{byTime ? compactTime(values[i]) || '—' : values[i] + ' 项'}</b><ChevronRight />
        </button>)}
      </div>
    </div>
  </section>
}

function TaskBreakdown({ item, categories, close, openDay }: { item: Group; categories: CategoryGroups } & Pick<Props, 'close' | 'openDay'>) {
  const [status, setStatus] = useState('全部')
  const shown = item.tasks.filter(t => status === '全部' || t.done === (status === '已完成'))
  return <Dialog title={item.title} close={close}>
    <div className="stat-breakdown">
      <div className="view-switch">
        {['全部', '已完成', '待完成'].map((s, i) =>
          <button key={s} aria-pressed={s === status} onClick={() => setStatus(s)}>{s} {[item.total, item.done, item.total - item.done][i]}</button>)}
      </div>
      {shown.map(t => <button key={t.id} className={categories.find(c => c.id === t.category)?.tone} onClick={() => openDay(t.date)} title="查看当天安排">
        <span>{shortDate(t.date)}</span>
        <i aria-label={t.done ? '已完成' : '待完成'}>{t.done && <Check />}</i>
        <strong>{t.title}</strong><span>{t.actual ? '实际 ' : t.minutes ? '预计 ' : ''}{compactTime(taskMinutes(t)) || '未估时'}</span><ArrowUpRight />
      </button>)}
      {!shown.length && <p className="empty">暂无{status}任务</p>}
    </div>
  </Dialog>
}

export function Statistics({ data, cursor, view, today, close, openDay }: Props) {
  const [date, setDate] = useState(cursor)
  const [weekly, setWeekly] = useState(view === 'week')
  const [selected, select] = useState('')
  const { dates, all, days, active, byCategory, byGoal, missing, recorded } = report(data, date, weekly)
  const current = [all, ...days, ...byCategory, ...byGoal].find(g => g.id === selected)
  const shift = (step: number) => setDate(weekly ? addDays(date, 7 * step) : monthStart(date, step))
  const range = weekly ? dates[0].slice(0, 4) + '年 ' + shortDate(dates[0]) + ' – ' + shortDate(dates[6]) : monthTitle(date)

  return <>
    <Dialog title="统计面板" close={close} action={
      <div className="view-switch">
        <button aria-pressed={weekly} onClick={() => setWeekly(true)}>按周</button>
        <button aria-pressed={!weekly} onClick={() => setWeekly(false)}>按月</button>
      </div>}>
      <div className="statistics">
        <div className="stat-period">
          <button className="icon" aria-label={weekly ? '上一周' : '上个月'} onClick={() => shift(-1)}><ChevronLeft /></button>
          <strong>{range}</strong>
          <button className="icon" aria-label={weekly ? '下一周' : '下个月'} onClick={() => shift(1)}><ChevronRight /></button>
          <button className="today-button" disabled={dates.includes(today)} onClick={() => setDate(today)}>{weekly ? '本周' : '本月'}</button>
        </div>
        {all.total ? <>
          <div className="stat-summary">
            <button onClick={() => select(all.id)}>
              <ProgressRing percent={all.percent} />
              <span><strong>任务完成率<ChevronRight /></strong>已完成 {all.done} / {all.total} 项</span>
            </button>
            <div><strong><CalendarDays />活跃 {active.length} 天</strong>
              {active.filter(d => d.done === d.total).length} 天全部完成</div>
            <div><strong><Clock3 />{all.minutes ? '合计 ' + compactTime(all.minutes) : '暂无用时'}</strong>
              {all.minutes ? '已完成 ' + (compactTime(all.finished) || '0分钟') : '可在任务中填写用时'}</div>
          </div>
          <div className="stat-charts">
            <DailyChart items={days} select={select} today={today} />
            <CategoryChart items={byCategory} select={select} />
          </div>
          {!!byGoal.length && <section className="stat-goals">
            <div className="stat-heading"><h3>目标关联任务</h3><span>完成 / 安排</span><span>用时</span></div>
            {byGoal.map(g => <button key={g.id} onClick={() => select(g.id)}>
              <strong><GoalSymbol icon={g.icon} /><span>{g.title}</span></strong>
              <span className="stat-ratio"><i><i style={{ width: g.percent + '%' }} /></i>{g.done} / {g.total} 项</span>
              <span>{compactTime(g.minutes) || '未估时'}</span><ChevronRight />
            </button>)}
          </section>}
          <p className="stat-note">按安排日期统计，不含任务池。{recorded} 项已记录实际用时，其余按预计用时计算{missing ? '，其中 ' + missing + ' 项未估时' : ''}。</p>
        </> : <div className="stat-empty"><CalendarDays /><h3>这{weekly ? '周' : '个月'}还没有安排</h3>
          <p>把任务排到日历上，就能在这里看到统计。</p></div>}
      </div>
    </Dialog>
    {current && <TaskBreakdown categories={byCategory} item={current} close={() => select('')} openDay={openDay} />}
  </>
}
