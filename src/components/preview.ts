// Use the top layer even inside a modal. Escape closes only this preview.
export function showPreview(box: HTMLElement, close: () => void, scrollArea = box) {
  box.showPopover()

  function dismiss(event: Event) {
    if (event.target instanceof Node && scrollArea.contains(event.target)) return
    close()
  }
  function escape(event: KeyboardEvent) {
    if (event.key !== 'Escape') return
    event.preventDefault()
    event.stopPropagation()
    close()
  }
  window.addEventListener('keydown', escape, true)
  window.addEventListener('scroll', dismiss, true)
  window.addEventListener('resize', dismiss)
  return () => {
    window.removeEventListener('keydown', escape, true)
    window.removeEventListener('scroll', dismiss, true)
    window.removeEventListener('resize', dismiss)
    box.hidePopover()
  }
}

export function centerPreview(box: HTMLElement, anchor: DOMRect) {
  const { width, height } = box.getBoundingClientRect()
  const center = anchor.left + anchor.width / 2
  const left = Math.max(8, Math.min(center - width / 2, innerWidth - width - 8))
  box.style.left = left + 'px'
  return { height, arrowX: center - left }
}
