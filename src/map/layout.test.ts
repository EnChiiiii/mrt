import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { Network } from '../types/network'
import { LINE_TAGS, STATION_LAYOUT, UNIT_X, UNIT_Y } from './layout'

const network = JSON.parse(readFileSync(new URL('../../public/data/network.json', import.meta.url), 'utf8')) as Network

describe('路線圖座標', () => {
  it('每個車站都有座標，沒有多餘的座標', () => {
    const ids = network.stations.map((s) => s.id).sort()
    expect(Object.keys(STATION_LAYOUT).sort()).toEqual(ids)
  })
  it('沒有兩站畫在同一個位置', () => {
    const seen = new Map<string, string>()
    for (const [id, p] of Object.entries(STATION_LAYOUT)) {
      const key = `${p.x},${p.y}`
      expect(seen.get(key), `${id} 和 ${seen.get(key)} 重疊`).toBeUndefined()
      seen.set(key, id)
    }
  })
  it('任兩站的距離至少一格（縮放到可點選時，間距 ≥ 44px）', () => {
    const pts = Object.entries(STATION_LAYOUT)
    let min = Infinity
    for (let i = 0; i < pts.length; i++)
      for (let j = i + 1; j < pts.length; j++) {
        const [, a] = pts[i]
        const [, b] = pts[j]
        min = Math.min(min, Math.hypot((a.x - b.x) * UNIT_X, (a.y - b.y) * UNIT_Y))
      }
    expect(min).toBeGreaterThanOrEqual(Math.min(UNIT_X, UNIT_Y))
  })
  it('每條路線都有路線名稱標籤', () => {
    expect(LINE_TAGS.map((t) => t.lineId).sort()).toEqual(network.lines.map((l) => l.id).sort())
  })
})
