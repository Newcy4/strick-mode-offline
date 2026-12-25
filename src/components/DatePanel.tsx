import { zhCN } from 'react-day-picker/locale'
import { Calendar } from '@/components/ui/calendar'
import { dateKey, localDate } from '@/domain/date'

type Props = { value: string; min: string; select: (value: string) => void }

export default function DatePanel({ value, min, select }: Props) {
  const selected = value ? localDate(value) : undefined
  const last = localDate('9999-12-31')
  return <Calendar mode="single" required autoFocus locale={zhCN} weekStartsOn={1}
    className="p-3 [--cell-size:min(35px,12vw)] [&_button]:text-[13px]"
    labels={{
      labelPrevious: () => '上个月', labelNext: () => '下个月', labelNav: () => '切换月份',
      labelDayButton: (date, modifiers) => [
        date.toLocaleDateString('zh-CN', { dateStyle: 'full' }),
        modifiers.today && '今天', modifiers.selected && '已选中',
      ].filter(Boolean).join('，'),
    }}
    selected={selected} defaultMonth={selected}
    startMonth={localDate(min)} endMonth={last}
    disabled={day => dateKey(day) < min || day > last}
    onSelect={day => select(dateKey(day))} />
}
