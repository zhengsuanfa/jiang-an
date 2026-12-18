import { useEffect } from 'react'

// A single delegated light for the edge of the pane being inspected. No idle animation.
export function usePanelEdge() {
  useEffect(() => {
    const allowed = matchMedia(
      '(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)',
    )
    let frame, current, target, x, y
    function clear() {
      current?.style.removeProperty('--edge-light')
      current = null
    }
    function paint() {
      frame = 0
      if (target !== current) clear()
      if (!target?.isConnected) return
      current = target
      const rect = current.getBoundingClientRect()
      const left = Math.round(x - rect.left),
        top = Math.round(y - rect.top)
      if (Math.min(left, top, rect.width - left, rect.height - top) > 148) return clear()
      current.style.setProperty(
        '--edge-light',
        'radial-gradient(160px circle at ' + left + 'px ' + top + 'px, #66f7ffbf, transparent 98%)',
      )
    }
    function move(e) {
      if (!allowed.matches || e.pointerType !== 'mouse' || e.buttons) return stop()
      target = e.target.closest('.pane, .overview, .subnav')
      x = e.clientX
      y = e.clientY
      if (!frame && (target || current)) frame = requestAnimationFrame(paint)
    }
    function stop() {
      cancelAnimationFrame(frame)
      frame = 0
      target = null
      clear()
    }
    document.addEventListener('pointermove', move, { passive: true })
    document.addEventListener('pointerleave', stop)
    window.addEventListener('blur', stop)
    allowed.addEventListener('change', stop)
    return () => {
      document.removeEventListener('pointermove', move)
      document.removeEventListener('pointerleave', stop)
      window.removeEventListener('blur', stop)
      allowed.removeEventListener('change', stop)
      stop()
    }
  }, [])
}
