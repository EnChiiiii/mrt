import { useCallback, useEffect, useLayoutEffect, useRef } from 'react'

/**
 * 路線圖的縮放與拖曳（不依賴外部套件）。
 * - 單指／滑鼠拖曳：移動
 * - 雙指：縮放
 * - 滾輪、觸控板：縮放
 * - 點一下（移動不超過 TAP_SLOP px）：呼叫 onTap，座標換算成地圖座標
 *
 * 拖曳時直接改 SVG 的 transform 屬性，不觸發 React 重新繪製，手機上比較順。
 */

export interface View {
  x: number
  y: number
  scale: number
}

interface Options {
  minScale: number
  maxScale: number
  initial: View
  onTap: (mapX: number, mapY: number, view: View, animateTo: (target: View) => void) => void
  onChange?: (view: View) => void
}

const TAP_SLOP = 8

/**
 * 動畫進度（0～1）。長度 0 或以下直接算完成。
 * iPhone 的計時只精確到 1 毫秒，第一格的時間常和開始時間相同，
 * 不先處理長度 0 的話會算出 0 ÷ 0（不是數字），地圖位置壞掉後就再也拖不動。
 */
export function animationProgress(now: number, start: number, duration: number): number {
  if (!(duration > 0)) return 1
  const p = (now - start) / duration
  return Number.isFinite(p) ? Math.min(1, Math.max(0, p)) : 1
}

/** 位置的三個數字都是正常數字才採用。 */
export function isValidView(v: View): boolean {
  return Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.scale) && v.scale > 0
}

export function usePanZoom(
  containerRef: React.RefObject<HTMLElement | null>,
  layerRef: React.RefObject<SVGGElement | null>,
  options: Options,
) {
  const view = useRef<View>({ ...options.initial })
  const lastGood = useRef<View>({ ...options.initial })
  const opts = useRef(options)
  useLayoutEffect(() => {
    opts.current = options
  })
  const animation = useRef<number | null>(null)

  const apply = useCallback(() => {
    // 保險：算出無效的位置時不採用，退回上一個正常位置，避免地圖卡死
    if (isValidView(view.current)) lastGood.current = view.current
    else view.current = { ...lastGood.current }
    const v = view.current
    layerRef.current?.setAttribute('transform', `translate(${v.x} ${v.y}) scale(${v.scale})`)
    opts.current.onChange?.(v)
  }, [layerRef])

  const clampScale = (s: number) => Math.min(opts.current.maxScale, Math.max(opts.current.minScale, s))

  /** 以螢幕上的 (cx, cy) 為中心縮放到 scale。 */
  const zoomAt = useCallback(
    (cx: number, cy: number, scale: number) => {
      const v = view.current
      const s = clampScale(scale)
      const k = s / v.scale
      view.current = { scale: s, x: cx - (cx - v.x) * k, y: cy - (cy - v.y) * k }
      apply()
    },
    [apply],
  )

  /** 平滑移動到指定的 view。 */
  const animateTo = useCallback(
    (target: View, duration = 280) => {
      if (animation.current) cancelAnimationFrame(animation.current)
      const from = { ...view.current }
      const to = { ...target, scale: clampScale(target.scale) }
      const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
      if (reduce || duration <= 0) {
        view.current = to
        apply()
        return
      }
      const t0 = performance.now()
      const step = (t: number) => {
        const p = animationProgress(t, t0, duration)
        const e = 1 - (1 - p) ** 3
        view.current = {
          x: from.x + (to.x - from.x) * e,
          y: from.y + (to.y - from.y) * e,
          scale: from.scale + (to.scale - from.scale) * e,
        }
        apply()
        animation.current = p < 1 ? requestAnimationFrame(step) : null
      }
      animation.current = requestAnimationFrame(step)
    },
    [apply],
  )

  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    apply()

    const pointers = new Map<number, { x: number; y: number }>()
    let start: { x: number; y: number; t: number; moved: boolean } | null = null
    let pinch: { dist: number; scale: number } | null = null

    const local = (e: { clientX: number; clientY: number }) => {
      const r = el.getBoundingClientRect()
      return { x: e.clientX - r.left, y: e.clientY - r.top }
    }

    /** 清掉所有手指紀錄。 */
    const reset = () => {
      pointers.clear()
      start = null
      pinch = null
    }

    const onDown = (e: PointerEvent) => {
      if (animation.current) cancelAnimationFrame(animation.current)
      // 「主要」手指代表一次新的觸碰開始，螢幕上沒有其他手指。
      // 這時還留著的紀錄都是沒收到放開通知的舊手指（例如 iPhone 往上滑回主畫面時，
      // 手指先碰到網頁，App 進背景後就收不到放開的通知），要清掉，否則拖曳會沒反應。
      if (e.isPrimary) reset()
      try {
        el.setPointerCapture(e.pointerId)
      } catch {
        // 有些瀏覽器在手指已放開時會拒絕，不影響拖曳
      }
      pointers.set(e.pointerId, local(e))
      if (pointers.size === 1) {
        start = { ...local(e), t: performance.now(), moved: false }
      } else if (pointers.size === 2) {
        const [a, b] = [...pointers.values()]
        pinch = { dist: Math.hypot(a.x - b.x, a.y - b.y), scale: view.current.scale }
        if (start) start.moved = true
      }
    }

    const onMove = (e: PointerEvent) => {
      const prev = pointers.get(e.pointerId)
      if (!prev) return
      const p = local(e)
      pointers.set(e.pointerId, p)
      if (pointers.size === 1) {
        if (start && Math.hypot(p.x - start.x, p.y - start.y) > TAP_SLOP) start.moved = true
        if (start?.moved) {
          view.current = { ...view.current, x: view.current.x + p.x - prev.x, y: view.current.y + p.y - prev.y }
          apply()
        }
      } else if (pointers.size === 2 && pinch) {
        const [a, b] = [...pointers.values()]
        const dist = Math.hypot(a.x - b.x, a.y - b.y)
        const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
        // 兩指中點移動也要跟著平移
        const prevMid =
          e.pointerId === [...pointers.keys()][0]
            ? { x: (prev.x + b.x) / 2, y: (prev.y + b.y) / 2 }
            : { x: (a.x + prev.x) / 2, y: (a.y + prev.y) / 2 }
        view.current = { ...view.current, x: view.current.x + mid.x - prevMid.x, y: view.current.y + mid.y - prevMid.y }
        zoomAt(mid.x, mid.y, (pinch.scale * dist) / pinch.dist)
      }
    }

    const onUp = (e: PointerEvent) => {
      const p = pointers.get(e.pointerId)
      pointers.delete(e.pointerId)
      if (pointers.size < 2) pinch = null
      if (pointers.size === 1) {
        // 雙指放開一指後，剩下那指繼續拖曳，但不算點擊
        const [rest] = [...pointers.values()]
        start = { ...rest, t: performance.now(), moved: true }
      }
      if (pointers.size === 0) {
        if (p && start && !start.moved && e.type === 'pointerup' && performance.now() - start.t < 600) {
          const v = view.current
          opts.current.onTap((p.x - v.x) / v.scale, (p.y - v.y) / v.scale, v, animateTo)
        }
        start = null
      }
    }

    // 瀏覽器收回這根手指的追蹤（而且沒有送來放開或取消）：當作取消，但不算點擊
    const onLost = (e: PointerEvent) => {
      if (pointers.has(e.pointerId)) onUp(new PointerEvent('pointercancel', { pointerId: e.pointerId }))
    }

    // App 切到背景或網頁被暫停：手指紀錄全部作廢
    const onHide = () => {
      if (document.visibilityState === 'hidden') reset()
    }

    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const p = local(e)
      // 觸控板捏合會帶 ctrlKey；一般滾輪也用來縮放
      const factor = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0025))
      zoomAt(p.x, p.y, view.current.scale * factor)
    }

    el.addEventListener('pointerdown', onDown)
    el.addEventListener('pointermove', onMove)
    el.addEventListener('pointerup', onUp)
    el.addEventListener('pointercancel', onUp)
    el.addEventListener('lostpointercapture', onLost)
    el.addEventListener('wheel', onWheel, { passive: false })
    document.addEventListener('visibilitychange', onHide)
    window.addEventListener('pagehide', reset)
    window.addEventListener('blur', reset)
    return () => {
      el.removeEventListener('pointerdown', onDown)
      el.removeEventListener('pointermove', onMove)
      el.removeEventListener('pointerup', onUp)
      el.removeEventListener('pointercancel', onUp)
      el.removeEventListener('lostpointercapture', onLost)
      el.removeEventListener('wheel', onWheel)
      document.removeEventListener('visibilitychange', onHide)
      window.removeEventListener('pagehide', reset)
      window.removeEventListener('blur', reset)
    }
  }, [containerRef, apply, zoomAt, animateTo])

  return { viewRef: view, zoomAt, animateTo }
}
