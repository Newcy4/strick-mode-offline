import { useLayoutEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Picker, type PickerProps } from './Picker'
import { isTime } from '@/domain/date'

const now = () => new Date().toTimeString().slice(0, 5)
const pad = (n: number) => String(n).padStart(2, '0')

function TimeColumn({ label, count, value, change }: {
  label: string; count: number; value: number; change: (part: number) => void
}) {
  const list = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const item = list.current!.children[value] as HTMLElement
    const viewport = list.current!.closest('[data-slot="scroll-area-viewport"]')!
    viewport.scrollTop = item.offsetTop - (viewport.clientHeight - item.offsetHeight) / 2
  }, [value])

  return <ScrollArea className="h-[160px] flex-1 **:data-[slot=scroll-area-viewport]:overscroll-contain">
    <div ref={list} role="listbox" aria-label={label} className="flex flex-col px-2"
      onKeyDown={event => {
        const next = { ArrowUp: value - 1, ArrowDown: value + 1, Home: 0, End: count - 1 }
        if (!Object.hasOwn(next, event.key)) return
        event.preventDefault()
        const index = (next[event.key as keyof typeof next] + count) % count
        change(index)
        const option = list.current!.children[index] as HTMLElement
        option.focus({ preventScroll: true })
      }}>
      {Array.from({ length: count }, (_, i) => <Button type="button" key={i} role="option"
        aria-selected={value === i} tabIndex={value === i ? 0 : -1}
        variant={value === i ? 'default' : 'ghost'} className="h-[32px] text-[14px] tabular-nums"
        onClick={() => change(i)}>{pad(i)}</Button>)}
    </div>
  </ScrollArea>
}

function TimePanel({ value, select }: { value: string; select: (value: string) => void }) {
  const [draft, setDraft] = useState(() => value || now())
  // Accept both 9:05 and 0905, but only persist a valid 24-hour HH:mm.
  const parts = /^(\d{1,2}):?(\d{2})$/.exec(draft)
  const time = parts ? parts[1].padStart(2, '0') + ':' + parts[2] : ''
  const valid = isTime(time)
  const [hour, minute] = valid ? time.split(':').map(Number) : [0, 0]
  return <div className="w-[206px] py-3">
    <div className="px-3">
      <input aria-label="输入时间" aria-invalid={!valid} inputMode="numeric" maxLength={5} placeholder="HH:mm"
        className="h-10 text-center text-[16px] font-semibold tabular-nums aria-invalid:border-destructive" value={draft}
        onFocus={e => e.currentTarget.select()}
        onChange={e => setDraft(e.target.value)}
        onKeyDown={e => {
          if (e.key !== 'Enter') return
          e.preventDefault()
          if (valid) select(time)
        }} />
    </div>
    <div className="my-2 flex text-center text-xs text-muted-foreground">
      <span className="flex-1">小时</span><span className="flex-1">分钟</span>
    </div>
    <div className="flex divide-x divide-border">
      <TimeColumn label="小时" count={24} value={hour} change={h => setDraft(pad(h) + ':' + pad(minute))} />
      <TimeColumn label="分钟" count={60} value={minute} change={m => setDraft(pad(hour) + ':' + pad(m))} />
    </div>
    <div className="mt-3 flex justify-between border-t border-border px-3 pt-3">
      <Button type="button" variant="ghost" onClick={() => select(now())}>此刻</Button>
      <Button type="button" className="px-5" disabled={!valid} onClick={() => select(time)}>确定</Button>
    </div>
  </div>
}

export function TimePicker(props: PickerProps) {
  return <Picker {...props} kind="time">
    {select => <TimePanel value={props.value} select={select} />}
  </Picker>
}
