import { useLayoutEffect, useMemo, useState } from 'react'
import { findCategory, type CategoryOption } from './categories'
import { activeTasks } from './planner'
import { project } from './repeats'
import type { Planner, Task } from './domain/model'
import { duration, weekOf, weekday, weekdays } from './domain/date'
import { limits } from './domain/limits'

function weeklySuggestions(data: Planner, today: string) {
  const week = weekOf(today)
  const tasks = activeTasks(project(data, week).tasks)
  const latest = new Map<string, Task>()
  // Later rows win ties when two tasks share the same scheduled time.
  for (const task of tasks) {
    if (!week.includes(task.date)) continue
    const key = task.title.trim().toLowerCase()
    const previous = latest.get(key)
    if (!previous || scheduledTime(task) >= scheduledTime(previous)) latest.set(key, task)
  }
  return [...latest.values()].sort((a, b) => scheduledTime(b).localeCompare(scheduledTime(a)))
}

function scheduledTime(task: Task) {
  return task.date + (task.plannedStart ?? '')
}

type Props = {
  value: string
  today: string
  source?: Planner
  categories: CategoryOption[]
  change: (title: string) => void
  reuse: (task: Task) => void
}

export function TaskNameInput({ value, today, source, categories, change, reuse }: Props) {
  const [open, setOpen] = useState(false)
  const [index, setIndex] = useState(-1)
  const options = useMemo(() => source ? weeklySuggestions(source, today) : [], [source, today])
  const prefix = value.trim().toLowerCase()
  const matches = prefix ? options.filter(t => t.title.trim().toLowerCase().startsWith(prefix)) : []
  const visible = open && matches.length > 0
  const activeId = visible && matches[index] ? 'suggestion-' + index : undefined
  useLayoutEffect(() => {
    if (activeId) document.getElementById(activeId)?.scrollIntoView({ block: 'nearest' })
  }, [activeId])

  function show() {
    setOpen(true)
    setIndex(-1)
  }

  function select(task: Task) {
    setOpen(false)
    setIndex(-1)
    reuse(task)
  }

  return <div className="task-name">
    <input autoFocus required maxLength={limits.taskTitle} aria-label="任务名称" className="task-input" placeholder="想做点什么？"
      value={value} autoComplete="off" role={source ? 'combobox' : undefined}
      aria-autocomplete={source ? 'list' : undefined} aria-expanded={source && visible}
      aria-controls={visible ? 'task-suggestions' : undefined}
      aria-activedescendant={activeId}
      onChange={e => {
        change(e.target.value)
        show()
      }}
      onClick={show}
      onBlur={() => setOpen(false)}
      onKeyDown={e => {
        if (!matches.length || e.nativeEvent.isComposing || e.keyCode === 229) return
        if (visible && e.key === 'Escape') {
          e.preventDefault()
          setOpen(false)
        } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault()
          setOpen(true)
          const offset = e.key === 'ArrowDown' ? 1 : -1
          const start = activeId ? index : offset === 1 ? -1 : 0
          setIndex((start + offset + matches.length) % matches.length)
        } else if (e.key === 'Enter' && activeId) {
          e.preventDefault()
          select(matches[index])
        }
      }} />
    {visible && <div className="task-suggestions" onMouseDown={e => e.preventDefault()}>
      <div className="suggestions-caption">本周任务<span>选择后复用配置</span></div>
      <div key={prefix} role="listbox" id="task-suggestions" aria-label="本周任务">
        {matches.map((task, i) => {
          const category = findCategory(categories, task.category)
          return <div key={task.id} role="option" id={'suggestion-' + i} aria-selected={index === i}
            className={category?.tone} onClick={() => select(task)}>
            <i />
            <span title={task.title}>{task.title}</span>
            <small>{category?.label}</small>
            <small>{duration(task.minutes) || '不限'} · 周{weekdays[weekday(task.date)]}</small>
          </div>
        })}
      </div>
    </div>}
  </div>
}
