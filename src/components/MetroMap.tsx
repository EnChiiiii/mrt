import { memo, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, type Ref } from 'react'
import { LINE_TAGS, SEGMENT_BENDS, STATION_LAYOUT, UNIT_X, UNIT_Y, type LabelSide } from '../map/layout.ts'
import type { Network, NetworkStation } from '../types/network.ts'
import { usePanZoom, type View } from './usePanZoom.ts'

/** 可點範圍至少 44×44 螢幕像素（CLAUDE.md）。車站最近間距是 UNIT_Y，所以縮放小於這個值時，點一下改為放大。 */
const MIN_TARGET_PX = 44
const SELECT_SCALE = MIN_TARGET_PX / UNIT_Y
const HIT_RADIUS_PX = 36

export interface MetroMapHandle {
  /** 把車站移到可見範圍中間（visibleTop：上方被搜尋框蓋住的高度；visibleBottom：下方被面板蓋住的高度） */
  focusStation: (stationId: string, visibleTop: number, visibleBottom: number) => void
  zoomBy: (factor: number) => void
  fitAll: () => void
}

interface Props {
  network: Network
  originId: string | null
  /** 每站的分鐘數；undefined 表示不顯示（沒有選起點）、null 表示無資料 */
  minutes: Map<string, number | null> | null
  onSelect: (stationId: string) => void
  /** 縮放太小、車站間距小於 44px 時為 true */
  onDenseChange?: (dense: boolean) => void
  ref?: Ref<MetroMapHandle>
}

const px = (x: number) => x * UNIT_X
const py = (y: number) => y * UNIT_Y

const LABEL_OFFSET: Record<LabelSide, { dx: number; dy: number; anchor: 'start' | 'middle' | 'end' }> = {
  r: { dx: 14, dy: 4, anchor: 'start' },
  l: { dx: -14, dy: 4, anchor: 'end' },
  t: { dx: 0, dy: -12, anchor: 'middle' },
  b: { dx: 0, dy: 20, anchor: 'middle' },
  tr: { dx: 9, dy: -12, anchor: 'start' },
  tl: { dx: -9, dy: -12, anchor: 'end' },
  br: { dx: 9, dy: 18, anchor: 'start' },
  bl: { dx: -9, dy: 18, anchor: 'end' },
}

function computeBounds() {
  const xs = Object.values(STATION_LAYOUT).map((s) => px(s.x))
  const ys = Object.values(STATION_LAYOUT).map((s) => py(s.y))
  const pad = 110
  return { minX: Math.min(...xs) - pad, maxX: Math.max(...xs) + pad, minY: Math.min(...ys) - pad, maxY: Math.max(...ys) + pad }
}
const BOUNDS = computeBounds()

export const MetroMap = memo(function MetroMap({ network, originId, minutes, onSelect, onDenseChange, ref }: Props) {
  const containerRef = useRef<HTMLDivElement>(null)
  const layerRef = useRef<SVGGElement>(null)
  const [dense, setDense] = useState(false)
  useEffect(() => onDenseChange?.(dense), [dense, onDenseChange])

  const codeToStation = useMemo(() => {
    const m = new Map<string, NetworkStation>()
    for (const s of network.stations) for (const c of s.codes) m.set(c.code, s)
    return m
  }, [network])

  const positioned = useMemo(
    () =>
      network.stations
        .filter((s) => STATION_LAYOUT[s.id])
        .map((s) => ({ station: s, pos: STATION_LAYOUT[s.id] })),
    [network],
  )

  const handleTap = useCallback(
    (mx: number, my: number, v: View, animateTo: (target: View) => void) => {
      let best: { id: string; d: number } | null = null
      for (const { station, pos } of positioned) {
        const d = Math.hypot(px(pos.x) - mx, py(pos.y) - my)
        if (!best || d < best.d) best = { id: station.id, d }
      }
      if (!best) return
      if (v.scale < SELECT_SCALE) {
        // 縮得太小，車站間距小於 44px：先放大，避免點錯旁邊的站
        const el = containerRef.current
        if (el && best.d * v.scale < HIT_RADIUS_PX * 2) {
          // 放大到可以點選的程度，並以點的位置為中心
          const s = SELECT_SCALE * 1.15
          animateTo({ scale: s, x: el.clientWidth / 2 - mx * s, y: el.clientHeight / 2 - my * s })
        }
        return
      }
      if (best.d * v.scale <= HIT_RADIUS_PX) onSelect(best.id)
    },
    [positioned, onSelect],
  )

  const initialView = useMemo<View>(() => ({ x: 0, y: 0, scale: 1.2 }), [])
  const { viewRef, zoomAt, animateTo } = usePanZoom(containerRef, layerRef, {
    minScale: 0.2,
    maxScale: 3,
    initial: initialView,
    onTap: handleTap,
    onChange: (v) => setDense(v.scale < SELECT_SCALE),
  })


  // 一開始以台北車站為中心
  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    animateTo({ scale: 1.2, x: el.clientWidth / 2, y: el.clientHeight * 0.42 }, 0)
  }, [animateTo])

  useImperativeHandle(
    ref,
    () => ({
      focusStation(stationId, visibleTop, visibleBottom) {
        const el = containerRef.current
        const pos = STATION_LAYOUT[stationId]
        if (!el || !pos) return
        const s = Math.max(viewRef.current.scale, SELECT_SCALE * 1.1)
        const bottom = Math.max(visibleTop + 60, el.clientHeight - visibleBottom)
        const cy = (visibleTop + bottom) / 2
        animateTo({ scale: s, x: el.clientWidth / 2 - px(pos.x) * s, y: cy - py(pos.y) * s })
      },
      zoomBy(factor) {
        const el = containerRef.current
        if (el) zoomAt(el.clientWidth / 2, el.clientHeight / 2, viewRef.current.scale * factor)
      },
      fitAll() {
        const el = containerRef.current
        if (!el) return
        const w = BOUNDS.maxX - BOUNDS.minX
        const h = BOUNDS.maxY - BOUNDS.minY
        const s = Math.min(el.clientWidth / w, el.clientHeight / h)
        animateTo({
          scale: s,
          x: (el.clientWidth - w * s) / 2 - BOUNDS.minX * s,
          y: (el.clientHeight - h * s) / 2 - BOUNDS.minY * s,
        })
      },
    }),
    [viewRef, zoomAt, animateTo],
  )

  const lineById = useMemo(() => new Map(network.lines.map((l) => [l.id, l])), [network])

  // 路線線段：全程與支線（區間車是全程的一段，不另外畫）
  const routePaths = useMemo(
    () =>
      network.routes
        .filter((r) => r.kind !== 'shortTurn')
        .map((r) => {
          const pts: string[] = []
          r.stationCodes.forEach((code, i) => {
            const st = codeToStation.get(code)
            const pos = st && STATION_LAYOUT[st.id]
            if (!pos) return
            if (i > 0) {
              const prev = r.stationCodes[i - 1]
              const bends = SEGMENT_BENDS[`${prev}>${code}`] ?? [...(SEGMENT_BENDS[`${code}>${prev}`] ?? [])].reverse()
              for (const [bx, by] of bends) pts.push(`${px(bx)},${py(by)}`)
            }
            pts.push(`${px(pos.x)},${py(pos.y)}`)
          })
          return { id: r.id, lineId: r.lineId, d: `M${pts.join('L')}` }
        }),
    [network, codeToStation],
  )

  // 需要出站、且兩站畫在不同位置的轉乘（例：新埔↔新埔民生）用虛線連起來
  const walkLinks = useMemo(() => {
    const seen = new Set<string>()
    const out: { key: string; x1: number; y1: number; x2: number; y2: number }[] = []
    for (const t of network.transfers) {
      const a = codeToStation.get(t.from)
      const b = codeToStation.get(t.to)
      if (!a || !b || a.id === b.id) continue
      const key = [a.id, b.id].sort().join('|')
      if (seen.has(key)) continue
      seen.add(key)
      const pa = STATION_LAYOUT[a.id]
      const pb = STATION_LAYOUT[b.id]
      if (pa && pb) out.push({ key, x1: px(pa.x), y1: py(pa.y), x2: px(pb.x), y2: py(pb.y) })
    }
    return out
  }, [network, codeToStation])

  return (
    <div className={`map ${dense ? 'map--dense' : ''}`} ref={containerRef}>
      <svg className="map__svg" role="group" aria-label="捷運路線圖。可用雙指縮放、拖曳，點車站查看時刻與分鐘數。">
        <g ref={layerRef}>
          {routePaths.map((r) => (
            <path key={r.id} d={r.d} className={`route line-${r.lineId}`} />
          ))}
          {walkLinks.map((w) => (
            <line key={w.key} x1={w.x1} y1={w.y1} x2={w.x2} y2={w.y2} className="walk-link" />
          ))}
          {LINE_TAGS.map((t) => {
            const pos = STATION_LAYOUT[t.stationId]
            const line = lineById.get(t.lineId)
            if (!pos || !line) return null
            const x = px(pos.x + t.dx)
            const y = py(pos.y + t.dy)
            const text = `${line.id} ${line.nameZh}`
            const w = 14 + text.length * 11
            return (
              <g key={t.lineId} transform={`translate(${x} ${y})`} className={`line-tag line-${t.lineId}`} aria-hidden="true">
                <rect x={-w / 2} y={-11} width={w} height={22} rx={11} />
                <text textAnchor="middle" y={4.5}>
                  {text}
                </text>
              </g>
            )
          })}
          {positioned.map(({ station, pos }) => {
            const x = px(pos.x)
            const y = py(pos.y)
            const isOrigin = station.id === originId
            const m = minutes?.get(station.id)
            const showMinutes = !!minutes && !isOrigin
            const interchange = station.codes.length > 1
            const lab = LABEL_OFFSET[pos.label]
            const lineClass = `line-${station.codes[0].lineId}`
            const label = showMinutes
              ? `${station.nameZh}，${m == null ? '無資料' : `${m} 分鐘`}`
              : station.nameZh
            return (
              <g
                key={station.id}
                className={`station ${interchange ? 'station--interchange' : ''} ${isOrigin ? 'station--origin' : ''} ${lineClass}`}
                transform={`translate(${x} ${y})`}
                role="button"
                tabIndex={0}
                aria-label={isOrigin ? `${station.nameZh}（目前起點）` : label}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    onSelect(station.id)
                  }
                }}
              >
                {isOrigin ? (
                  <>
                    <circle r={13} className="station__origin-ring" />
                    <text className="station__origin-text" textAnchor="middle" y={4.5}>
                      起
                    </text>
                  </>
                ) : showMinutes ? (
                  <>
                    <rect x={-14} y={-9} width={28} height={18} rx={9} className="station__pill" />
                    <text className="station__pill-text" textAnchor="middle" y={4}>
                      {m == null ? '無' : m}
                    </text>
                  </>
                ) : (
                  <circle r={interchange ? 7 : 5} className="station__dot" />
                )}
                <text
                  className={`station__label ${isOrigin ? 'station__label--origin' : ''}`}
                  x={lab.dx * (showMinutes && (pos.label === 'r' || pos.label === 'l') ? 1.25 : 1)}
                  y={lab.dy}
                  textAnchor={lab.anchor}
                >
                  {station.nameZh}
                </text>
              </g>
            )
          })}
        </g>
      </svg>
    </div>
  )
})
