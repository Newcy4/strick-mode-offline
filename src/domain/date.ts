import type { ActualTime } from './model'

export const weekdays = ['一', '二', '三', '四', '五', '六', '日']

const pad = (value: number) => String(value).padStart(2, '0')
export const dateKey = (date = new Date()) =>
  [date.getFullYear(), pad(date.getMonth() + 1), pad(date.getDate())].join('-')
export const localDate = (date: string) => new Date(date + 'T12:00:00')
export const dayNumber = (date: string) => Number(date.slice(-2))
export const monthNumber = (date: string) => Number(date.slice(5, 7))
export const monthDay = (date: string) => monthNumber(date) + '/' + dayNumber(date)
export const paddedMonthDay = (date: string) => date.slice(5).replace('-', '/')
export const monthTitle = (date: string) => date.slice(0, 4) + '年' + monthNumber(date) + '月'
export const weekday = (date: string) => (localDate(date).getDay() + 6) % 7
export function addDays(date: string, days: number) {
  const value = localDate(date)
  value.setDate(value.getDate() + days)
  return dateKey(value)
}
export function monthStart(date: string, offset = 0) {
  const value = localDate(date)
  value.setMonth(value.getMonth() + offset, 1)
  return dateKey(value)
}
export function weekOf(date: string) {
  return Array.from({ length: 7 }, (_, i) => addDays(date, i - weekday(date)))
}
export function monthOf(date: string) {
  const first = monthStart(date)
  const last = addDays(monthStart(date, 1), -1)
  const days = Math.ceil((weekday(first) + dayNumber(last)) / 7) * 7
  return Array.from({ length: days }, (_, i) => addDays(first, i - weekday(first)))
}
export function duration(minutes: number) {
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return [hours && hours + ' 小时', rest && rest + ' 分钟'].filter(Boolean).join(' ')
}

export const dayMinutes = 24 * 60

export function minutesOf(time: string) {
  return Number(time.slice(0, 2)) * 60 + Number(time.slice(3))
}

export function clock(minute: number) {
  return pad(Math.floor(minute / 60)) + ':' + pad(minute % 60)
}

export const isTime = (s: unknown): s is string => typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s)

// Clock times are local to the scheduled day. Crossing midnight is explicit
// so that a mistyped end time cannot silently add nearly 24 hours.
export function elapsed({ start, end, nextDay }: ActualTime) {
  if (!isTime(start) || !isTime(end) || typeof nextDay !== 'boolean') return 0
  const diff = minutesOf(end) - minutesOf(start) + (nextDay ? dayMinutes : 0)
  return diff > 0 && diff <= dayMinutes ? diff : 0
}
