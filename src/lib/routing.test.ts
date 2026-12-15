import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { buildGraph, travelFrom } from './routing'
import type { Network, NetworkTransfer } from '../types/network'

const network: Network = JSON.parse(readFileSync(new URL('../../public/data/network.json', import.meta.url), 'utf8'))
const graph = buildGraph(network)

const stationOf = (code: string) => network.stations.find((s) => s.codes.some((c) => c.code === code))!.id
const result = (fromCode: string, toCode: string, g = graph) =>
  travelFrom(g, stationOf(fromCode)).find((r) => r.stationId === stationOf(toCode))!

/** 獨立算法：同一條行駛路線上兩站的時間 = 各段行駛時間 + 中途站停靠時間 */
function rideSeconds(routeId: string, from: string, to: string): number {
  const r = network.routes.find((x) => x.id === routeId)!
  let i = r.stationCodes.indexOf(from)
  let j = r.stationCodes.indexOf(to)
  if (i > j) [i, j] = [j, i]
  let sum = 0
  for (let k = i; k < j; k++) sum += r.runSeconds![k]
  for (let k = i + 1; k < j; k++) sum += r.dwellSeconds![k]
  return sum
}
const transferSeconds = (from: string, to: string) =>
  network.transfers.find((t) => t.from === from && t.to === to)!.minutes * 60
const skipTransferAt = (codes: string[]) => (t: NetworkTransfer) => codes.includes(t.from) || codes.includes(t.to)
const transferCodes = (r: ReturnType<typeof result>) =>
  r.fastest!.legs.flatMap((l) => (l.kind === 'transfer' ? [l.from, l.to] : []))

describe('到各站分鐘數（Dijkstra）', () => {
  it('同站為 0 分鐘', () => {
    for (const code of ['BL12', 'O12', 'Y16', 'R22A']) {
      const r = result(code, code)
      expect(r.minutes).toBe(0)
      expect(r.fastest!.transfers).toBe(0)
    }
  })

  it('同一條線的時間等於各段加總（含中途停靠）', () => {
    for (const [routeId, from, to] of [
      ['BL-1', 'BL01', 'BL10'],
      ['R-1', 'R28', 'R15'],
      ['BR-1', 'BR01', 'BR24'],
      ['Y-1', 'Y20', 'Y08'],
    ] as const) {
      const r = result(from, to)
      const expected = rideSeconds(routeId, from, to)
      // 同線直達 = 轉乘 0 次的走法；若最快走法有轉乘，直達會列在「最少轉乘」
      const direct = r.fastest!.transfers === 0 ? r.fastest! : r.fewestTransfers!
      expect(direct.transfers).toBe(0)
      expect(direct.seconds, `${from}→${to}`).toBe(expected)
      expect(direct.minutes).toBe(Math.ceil(expected / 60))
      expect(direct.legs).toEqual([expect.objectContaining({ kind: 'ride', routeId, from, to })])
      expect(r.fastest!.seconds).toBeLessThanOrEqual(expected)
    }
  })

  it('動物園到南港展覽館：在忠孝復興換板南線比全程坐文湖線快，兩種都列出', () => {
    const r = result('BR01', 'BR24')
    expect(r.fastest!.transfers).toBe(1)
    expect(r.fastest!.seconds).toBeLessThan(rideSeconds('BR-1', 'BR01', 'BR24'))
    expect(r.fewestTransfers!.transfers).toBe(0)
  })

  it('北投到松江南京：民權西路和中山兩種轉乘都有納入比較', () => {
    const viaMinquan = rideSeconds('R-1', 'R22', 'R13') + transferSeconds('R13', 'O11') + rideSeconds('O-1', 'O11', 'O08')
    const viaZhongshan = rideSeconds('R-1', 'R22', 'R11') + transferSeconds('R11', 'G14') + rideSeconds('G-1', 'G14', 'G15')
    // 不讓在中山轉乘 → 走民權西路；不讓在民權西路轉乘 → 走中山
    const noZhongshan = result('R22', 'G15', buildGraph(network, { skipTransfer: skipTransferAt(['R11', 'G14']) }))
    const noMinquan = result('R22', 'G15', buildGraph(network, { skipTransfer: skipTransferAt(['R13', 'O11']) }))
    expect(noZhongshan.fastest!.seconds).toBe(viaMinquan)
    expect(transferCodes(noZhongshan)).toEqual(['R13', 'O11'])
    expect(noMinquan.fastest!.seconds).toBe(viaZhongshan)
    expect(transferCodes(noMinquan)).toEqual(['R11', 'G14'])
    // 兩種都可以時，取較快的那個
    const both = result('R22', 'G15')
    expect(both.fastest!.seconds).toBe(Math.min(viaMinquan, viaZhongshan))
    expect(both.fastest!.transfers).toBe(1)
  })

  it('蘆洲到迴龍：轉乘次數為 1（在大橋頭換車）', () => {
    const r = result('O54', 'O21')
    expect(r.fastest!.transfers).toBe(1)
    expect(transferCodes(r)).toEqual(['O12', 'O12'])
    expect(r.fewestTransfers).toBeNull() // 最少轉乘也是 1 次，同一種走法
  })

  it('新北投、小碧潭支線要換車', () => {
    expect(result('R22A', 'R21').fastest!.transfers).toBe(1)
    expect(result('G03A', 'G02').fastest!.transfers).toBe(1)
    expect(result('G03A', 'G03').fastest!.transfers).toBe(0)
  })

  it('板橋到大坪林：有納入搭環狀線的走法', () => {
    const r = result('BL07', 'G04')
    const plans = [r.fastest!, r.fewestTransfers].filter((p) => p !== null)
    const viaY = plans.find((p) => p.legs.some((l) => l.kind === 'ride' && l.lineId === 'Y'))
    expect(viaY).toBeDefined()
    expect(viaY!.transfers).toBe(0)
    expect(viaY!.seconds).toBe(rideSeconds('Y-1', 'Y16', 'Y07'))
    expect(r.fastest!.seconds).toBeLessThanOrEqual(viaY!.seconds)
  })

  it('新埔民生和新埔之間可以轉乘（出站步行）', () => {
    for (const [a, b] of [['Y17', 'BL08'], ['BL08', 'Y17']]) {
      const r = result(a, b)
      expect(r.fastest!.seconds).toBe(transferSeconds(a, b))
      expect(r.fastest!.transfers).toBe(1)
      expect(r.fastest!.legs).toEqual([expect.objectContaining({ kind: 'transfer', onSite: false })])
      expect(r.fastest!.steps.join('')).toContain('出站')
    }
  })

  it('從每一站出發，都能到達範圍內所有車站；最快與最少轉乘的關係正確', () => {
    for (const s of network.stations) {
      const all = travelFrom(graph, s.id)
      expect(all).toHaveLength(network.stations.length)
      for (const r of all) {
        expect(r.minutes, `${s.nameZh}→${r.stationId}`).not.toBeNull()
        if (r.fewestTransfers) {
          expect(r.fewestTransfers.transfers).toBeLessThan(r.fastest!.transfers)
          expect(r.fewestTransfers.seconds).toBeGreaterThanOrEqual(r.fastest!.seconds)
        }
      }
    }
  })
})
