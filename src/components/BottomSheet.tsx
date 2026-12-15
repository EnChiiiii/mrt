import { useRef, useState, type ReactNode } from 'react'

export type SheetSnap = 'half' | 'full'

interface Props {
  open: boolean
  snap: SheetSnap
  onSnapChange: (s: SheetSnap) => void
  onClose: () => void
  label: string
  children: ReactNode
}

/**
 * 手機：從下方滑出的面板，拖曳上方把手可在「半開／全開」間切換，往下拖可關閉。
 * 桌機（寬 900px 以上）：固定在右側的側欄。
 */
export function BottomSheet({ open, snap, onSnapChange, onClose, label, children }: Props) {
  const [drag, setDrag] = useState<number | null>(null)
  const startY = useRef(0)

  return (
    <aside
      className={`sheet sheet--${snap} ${open ? 'sheet--open' : ''} ${drag !== null ? 'sheet--dragging' : ''}`}
      style={drag !== null ? { transform: `translateY(${Math.max(-200, drag)}px)` } : undefined}
      aria-label={label}
      aria-hidden={!open}
    >
      <button
        type="button"
        className="sheet__handle"
        aria-label={snap === 'half' ? '展開面板' : '縮小面板'}
        onClick={() => onSnapChange(snap === 'half' ? 'full' : 'half')}
        onPointerDown={(e) => {
          startY.current = e.clientY
          e.currentTarget.setPointerCapture(e.pointerId)
          setDrag(0)
        }}
        onPointerMove={(e) => {
          if (drag !== null) setDrag(e.clientY - startY.current)
        }}
        onPointerUp={(e) => {
          const dy = e.clientY - startY.current
          setDrag(null)
          if (Math.abs(dy) < 8) return // 當作點擊，交給 onClick
          e.preventDefault()
          if (dy < -40) onSnapChange('full')
          else if (dy > 40) {
            if (snap === 'full') onSnapChange('half')
            else onClose()
          }
        }}
        onPointerCancel={() => setDrag(null)}
      >
        <span className="sheet__grip" />
      </button>
      <div className="sheet__body">{children}</div>
    </aside>
  )
}
