import { useRef, useState, type ReactNode } from 'react'
import { CalendarDays, Clock3 } from 'lucide-react'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'

export type PickerProps = {
  id?: string
  label: string
  value: string
  disabled?: boolean
  onChange: (value: string) => void
}

type Props = PickerProps & {
  kind: 'date' | 'time'
  children: (select: (value: string) => void) => ReactNode
}

export function Picker({ id, label, value, disabled, onChange, kind, children }: Props) {
  const trigger = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const [container, setContainer] = useState<HTMLDialogElement | null>(null)
  const Icon = kind === 'date' ? CalendarDays : Clock3

  return <Popover open={open} onOpenChange={next => {
    // A modal <dialog> makes portals attached to the document body inert.
    if (next) setContainer(trigger.current!.closest('dialog'))
    setOpen(next)
  }}>
    <PopoverTrigger ref={trigger} id={id} type="button" className="picker-trigger"
      disabled={disabled} aria-label={label} aria-description={value || '未选择'}>
      <span className={value ? undefined : 'text-muted-foreground'}>
        {value ? value.replaceAll('-', '/') : kind === 'date' ? '选择日期' : '--:--'}
      </span>
      <Icon />
    </PopoverTrigger>
    <PopoverContent container={container} aria-label={label} sideOffset={6} collisionPadding={8}
      onOpenAutoFocus={event => {
        // Avoid opening a phone keyboard over the two scrollable columns.
        if (kind === 'time' && matchMedia('(pointer: coarse)').matches) event.preventDefault()
      }}
      className="max-h-(--radix-popover-content-available-height) w-auto gap-0 overflow-y-auto overscroll-contain rounded-xl p-0 shadow-lg motion-reduce:animate-none">
      {children(next => { onChange(next); setOpen(false) })}
    </PopoverContent>
  </Popover>
}
