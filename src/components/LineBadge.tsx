import type { NetworkLine } from '../types/network.ts'

/** 路線標籤：顏色＋文字代碼，不只靠顏色辨識。 */
export function LineBadge({ line, withName = false }: { line: NetworkLine; withName?: boolean }) {
  return (
    <span className={`line-badge line-${line.id}`} title={line.nameZh}>
      <span className="line-badge__code">{line.id}</span>
      {withName && <span className="line-badge__name">{line.nameZh}</span>}
    </span>
  )
}
