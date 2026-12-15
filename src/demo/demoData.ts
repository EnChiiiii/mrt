/**
 * ⚠ 示意用的假資料，全部集中在這個檔案。
 * 規則（CLAUDE.md）：分鐘數一律 88，畫面上方固定顯示「示意資料」。
 * 時刻已在階段 2 換成真資料；階段 3 換成真的分鐘數後要刪除這個檔案，正式打包時若仍存在就讓打包失敗。
 */
import type { Network } from '../types/network.ts'
import type { TravelResult } from '../types/schedule.ts'

export const IS_DEMO = true
export const DEMO_MINUTES = 88

export function demoTravel(network: Network, originId: string): TravelResult[] {
  return network.stations
    .filter((s) => s.id !== originId)
    .map((s, i) => {
      const fastest = { minutes: DEMO_MINUTES, transfers: 1, steps: ['（示意）搭乘 ○○線 往○○', '（示意）於 ○○ 站轉乘 ○○線', `抵達 ${s.nameZh}`] }
      // 示意：每 5 站有一站顯示「最快」和「最少轉乘」兩種走法
      const fewest = i % 5 === 0 ? { minutes: DEMO_MINUTES, transfers: 0, steps: ['（示意）搭乘 ○○線 往○○，不用轉乘', `抵達 ${s.nameZh}`] } : null
      return { stationId: s.id, minutes: DEMO_MINUTES, fastest, fewestTransfers: fewest }
    })
}
