/**
 * 把 TDX 原始資料的路線、車站、站序、轉乘轉成 public/data/network.json。
 * 只含路網，不含時刻。用法：node scripts/build-network.ts
 *
 * 規則：
 * - 範圍：北捷全部路線 + 新北捷運環狀線（scripts/lib/raw.ts 的 IN_SCOPE_LINES）。
 * - 「車站」= 同名且有轉乘資料相連的車站代碼合在一起（例：板橋 BL07 + Y16）。
 *   名稱不同的（新埔 BL08 / 新埔民生 Y17）不合併，以轉乘連結表示。
 * - 缺資料就報錯，不默默略過。
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { IN_SCOPE_LINES, ROOT, loadRaw, type Name } from './lib/raw.ts'
import type { Network, NetworkDestination, NetworkLine, NetworkRoute, NetworkStation, NetworkTransfer } from '../src/types/network.ts'

interface RawLine {
  LineID: string
  LineName: Name
  LineColor: string
}
interface RawStation {
  StationID: string
  StationName: Name
}
interface RawStationOfRoute {
  LineID: string
  RouteID: string
  Direction: number
  Stations: { Sequence: number; StationID: string }[]
  SrcUpdateTime: string
}
interface RawTransfer {
  FromLineID: string
  FromStationID: string
  ToLineID: string
  ToStationID: string
  IsOnSiteTransfer: number
  TransferTime: number
}

const errors: string[] = []
const lines: NetworkLine[] = []
const codeInfo = new Map<string, { lineId: string; name: Name }>()
const routes: NetworkRoute[] = []
const transfersRaw: RawTransfer[] = []
const sourceDates: Record<string, string> = {}

for (const [system, lineIds] of Object.entries(IN_SCOPE_LINES)) {
  const rawLines = loadRaw<RawLine>(system, 'Line').rows
  const rawStations = new Map(loadRaw<RawStation>(system, 'Station').rows.map((s) => [s.StationID, s]))
  const sor = loadRaw<RawStationOfRoute>(system, 'StationOfRoute')

  for (const lineId of lineIds) {
    const l = rawLines.find((x) => x.LineID === lineId)
    if (!l) {
      errors.push(`${system} 缺少路線 ${lineId}`)
      continue
    }
    lines.push({ id: lineId, system, nameZh: l.LineName.Zh_tw, nameEn: l.LineName.En, color: l.LineColor.toLowerCase() })

    const lineRoutes = sor.rows.filter((r) => r.LineID === lineId && r.Direction === 0)
    if (!lineRoutes.length) errors.push(`${system} ${lineId} 沒有任何行駛路線站序`)
    for (const r of lineRoutes) {
      const ids = [...r.Stations].sort((a, b) => a.Sequence - b.Sequence).map((s) => s.StationID)
      for (const id of ids) {
        const st = rawStations.get(id)
        if (!st) {
          errors.push(`${system} 站序有 ${id}，但車站資料沒有這站`)
          continue
        }
        codeInfo.set(id, { lineId, name: st.StationName })
      }
      routes.push({ id: r.RouteID, lineId, stationCodes: ids, kind: 'full' })
    }
    sourceDates[`${system}-StationOfRoute`] = sor.rows[0]?.SrcUpdateTime ?? ''
  }

  for (const t of loadRaw<RawTransfer>(system, 'LineTransfer').rows) transfersRaw.push(t)
}

// 區間車：站序是同一條路線另一條行駛路線的連續一段 → 標記為 shortTurn
for (const r of routes) {
  const others = routes.filter((o) => o !== r && o.lineId === r.lineId && o.stationCodes.length > r.stationCodes.length)
  const isSub = others.some((o) => o.stationCodes.join(',').includes(r.stationCodes.join(',')))
  if (isSub) r.kind = 'shortTurn'
}
// 支線：不是區間車、且只有 2 站、和主線共用一個端點（七張–小碧潭、北投–新北投）
for (const r of routes) {
  if (r.kind === 'full' && r.stationCodes.length <= 3) {
    const main = routes.find((o) => o !== r && o.lineId === r.lineId && o.kind === 'full' && o.stationCodes.length > 3 && o.stationCodes.includes(r.stationCodes[0]))
    if (main) r.kind = 'branch'
  }
}

// 轉乘：兩端都在範圍內；同一組只留一筆，記錄雙向時間
const inScopeCode = (id: string) => codeInfo.has(id)
const transfers: NetworkTransfer[] = []
for (const t of transfersRaw) {
  if (!inScopeCode(t.FromStationID) || !inScopeCode(t.ToStationID)) continue
  const isBranch = t.FromStationID === t.ToStationID
  const fromRouteLine = t.FromLineID
  const toRouteLine = t.ToLineID
  const existing = transfers.find(
    (x) => x.from === t.FromStationID && x.to === t.ToStationID && x.fromLine === fromRouteLine && x.toLine === toRouteLine,
  )
  if (existing) {
    if (existing.minutes !== t.TransferTime) {
      errors.push(`${t.FromStationID}→${t.ToStationID} 兩個來源的轉乘時間不同：${existing.minutes} / ${t.TransferTime}`)
    }
    continue
  }
  transfers.push({
    from: t.FromStationID,
    to: t.ToStationID,
    fromLine: fromRouteLine,
    toLine: toRouteLine,
    minutes: t.TransferTime,
    onSite: t.IsOnSiteTransfer === 1,
    branch: isBranch,
  })
}

// 車站：同名且有轉乘資料相連的代碼合併
const parent = new Map<string, string>()
const find = (x: string): string => {
  while (parent.get(x) !== x) x = parent.get(x)!
  return x
}
for (const id of codeInfo.keys()) parent.set(id, id)
for (const t of transfers) {
  if (t.branch) continue
  if (codeInfo.get(t.from)!.name.Zh_tw === codeInfo.get(t.to)!.name.Zh_tw) parent.set(find(t.from), find(t.to))
}
const lineOrder = lines.map((l) => l.id)
const groups = new Map<string, string[]>()
for (const id of codeInfo.keys()) {
  const root = find(id)
  if (!groups.has(root)) groups.set(root, [])
  groups.get(root)!.push(id)
}
const stations: NetworkStation[] = [...groups.values()].map((codes) => {
  codes.sort((a, b) => lineOrder.indexOf(codeInfo.get(a)!.lineId) - lineOrder.indexOf(codeInfo.get(b)!.lineId))
  const first = codeInfo.get(codes[0])!
  const names = new Set(codes.map((c) => codeInfo.get(c)!.name.Zh_tw))
  if (names.size > 1) errors.push(`合併的車站名稱不一致：${codes.join(',')}`)
  return {
    id: codes.join('_'),
    nameZh: first.name.Zh_tw,
    nameEn: first.name.En,
    codes: codes.map((c) => ({ code: c, lineId: codeInfo.get(c)!.lineId })),
  }
})

// 每站每路線代碼的終點方向
interface RawTimetable {
  LineID: string
  StationID: string
  DestinationStaionID: string
}
const destPairs = new Set<string>()
for (const [system, lineIds] of Object.entries(IN_SCOPE_LINES)) {
  const tt = loadRaw<RawTimetable>(system, 'StationTimeTable').rows.filter((r) => lineIds.includes(r.LineID))
  const linesWithTimetable = new Set(tt.map((r) => r.LineID))
  const fl = loadRaw<RawTimetable>(system, 'FirstLastTimetable').rows.filter(
    (r) => lineIds.includes(r.LineID) && !linesWithTimetable.has(r.LineID),
  )
  // 起站等於終點站的資料不是發車資料（見 docs/data-report.md），排除
  for (const r of [...tt, ...fl]) {
    if (r.StationID !== r.DestinationStaionID) destPairs.add(`${r.StationID}>${r.DestinationStaionID}`)
  }
}
const destinations: Record<string, NetworkDestination[]> = {}
for (const pair of [...destPairs].sort()) {
  const [code, dest] = pair.split('>')
  const lineId = codeInfo.get(code)?.lineId
  if (!lineId || !codeInfo.has(dest)) {
    errors.push(`時刻資料的車站或終點不在路網中：${pair}`)
    continue
  }
  const route = routes.find((r) => r.lineId === lineId && r.stationCodes.includes(code) && r.stationCodes.includes(dest))
  if (!route) {
    errors.push(`找不到同時包含 ${code} 與終點 ${dest} 的行駛路線`)
    continue
  }
  const direction = route.stationCodes.indexOf(dest) > route.stationCodes.indexOf(code) ? 0 : 1
  const shortTurn = !routes.some(
    (r) =>
      r.lineId === lineId &&
      r.kind !== 'shortTurn' &&
      r.stationCodes.includes(code) &&
      (r.stationCodes[0] === dest || r.stationCodes.at(-1) === dest),
  )
  ;(destinations[code] ??= []).push({ dest, direction, shortTurn })
}
for (const list of Object.values(destinations)) {
  list.sort((a, b) => a.direction - b.direction || Number(a.shortTurn) - Number(b.shortTurn) || a.dest.localeCompare(b.dest))
}
for (const code of codeInfo.keys()) {
  if (!destinations[code]?.length) errors.push(`${code} 沒有任何終點方向`)
}

if (errors.length) {
  console.error('路網資料有問題：\n' + errors.map((e) => `- ${e}`).join('\n'))
  process.exit(1)
}

const network: Network = {
  generatedAt: new Date().toISOString(),
  sourceDates,
  lines,
  routes,
  stations,
  transfers,
  destinations,
}
mkdirSync(join(ROOT, 'public', 'data'), { recursive: true })
writeFileSync(join(ROOT, 'public', 'data', 'network.json'), JSON.stringify(network))
console.log(
  `network.json：${lines.length} 條路線、${routes.length} 條行駛路線、${stations.length} 個車站（${codeInfo.size} 個車站代碼）、${transfers.length} 筆轉乘`,
)
