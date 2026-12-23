import { lazy, Suspense } from 'react'
import { Picker, type PickerProps } from './Picker'

const DatePanel = lazy(() => import('./DatePanel'))

export function DatePicker({ min = '1000-01-01', ...props }: PickerProps & { min?: string }) {
  return <Picker {...props} kind="date">
    {select => <Suspense fallback={<div className="grid h-72 w-72 place-items-center">正在加载日历…</div>}>
      <DatePanel value={props.value} min={min} select={select} />
    </Suspense>}
  </Picker>
}
