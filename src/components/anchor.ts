type Viewport = { width: number; height: number; offsetLeft: number; offsetTop: number }

export function clampPosition(start: number, min: number, max: number) {
  return Math.max(min, Math.min(start, max))
}

// The caller owns the effect timing and placement strategy. Measure after the
// native dialog enters the top layer, outside its parent's scroll container.
export function showAnchored(dialog: HTMLDialogElement, anchor: HTMLElement,
  place: (rect: DOMRect, viewport: Viewport) => void, trackScroll = false) {
  const viewport = window.visualViewport
  function position() {
    place(anchor.getBoundingClientRect(), viewport ?? {
      width: window.innerWidth, height: window.innerHeight, offsetLeft: 0, offsetTop: 0,
    })
  }
  dialog.showModal()
  position()
  window.addEventListener('resize', position)
  viewport?.addEventListener('resize', position)
  if (trackScroll) viewport?.addEventListener('scroll', position)
  return () => {
    window.removeEventListener('resize', position)
    viewport?.removeEventListener('resize', position)
    if (trackScroll) viewport?.removeEventListener('scroll', position)
    dialog.close()
  }
}
