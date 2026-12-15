/**
 * 檢查 data/raw/ 的 TDX 原始資料，產生 docs/data-inspection.md（自動產生的明細）。
 * 用法：node scripts/inspect-raw.ts
 *
 * 只做統計與比對，不修改資料。人寫的結論放在 docs/data-report.md。
 */
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { formatServiceMinutes, toServiceMinutes } from '../src/lib/time.ts'
import {
  IN_SCOPE_LINES,
  ROOT,
  describeServiceDay,
  loadRaw,
  type Name,
  type ServiceDay,
} from './lib/raw.ts'

const SYSTEMS = ['TRTC', 'NTMC'] as const
const DATASETS = [
  'Line',
  'Route',
  'Station',
  'StationOfLine',
  'StationOfRoute',
  'StationTimeTable',
  'FirstLastTimetable',
  'Frequency',
  'S2STravelTime',
  'LineTransfer',
]

interface TimetableRow {
  RouteID: string
  LineID: string
  StationID: string
  StationName: Name
  Direction?: number
  DestinationStaionID: string
  DestinationStationName: Name
  Timetables: { Sequence: number; DepartureTime?: string; ArrivalTime?: string }[]
  ServiceDay: ServiceDay
}
interface FirstLastRow {
  LineID: string
  StationID: string
  StationName: Name
  TripHeadSign: string
  DestinationStaionID: string
  DestinationStationName: Name
  FirstTrainTime: string
  LastTrainTime: string
  ServiceDay: ServiceDay
}
interface StationOfLineRow {
  LineID: string
  Stations: { Sequence: number; StationID: string; StationName: Name }[]
}
interface StationOfRouteRow extends StationOfLineRow {
  RouteID: string
  Direction: number
}
interface S2SRow {
  LineID: string
  RouteID: string
  TrainType: number
  TravelTimes: {
    FromStationID: string
    ToStationID: string
    RunTime: number
    StopTime: number
  }[]
}
interface TransferRow {
  FromLineID: string
  FromStationID: string
  FromStationName: Name
  ToLineID: string
  ToStationID: string
  ToStationName: Name
  IsOnSiteTransfer: number
  TransferTime: number
  TransferDescription?: string
}

const out: string[] = []
const p = (s = '') => out.push(s)
const inScope = (sys: string, lineId: string) => IN_SCOPE_LINES[sys]?.includes(lineId) ?? false
const unique = <T,>(xs: T[]) => [...new Set(xs)]

p('# 原始資料檢查明細（自動產生）')
p()
p('> 由 `node scripts/inspect-raw.ts` 產生，請勿手動修改。結論與建議見 `docs/data-report.md`。')
p()

// ---------- A. 資料日期 ----------
p('## A. 各資料集筆數與更新日期')
p()
p('| 系統 | 資料集 | 筆數 | 來源更新時間 SrcUpdateTime | 平台更新時間 UpdateTime | 下載時間 |')
p('|---|---|---|---|---|---|')
for (const sys of SYSTEMS) {
  for (const ds of DATASETS) {
    const f = loadRaw<any>(sys, ds)
    const src = unique(f.rows.map((r) => r.SrcUpdateTime ?? '—')).sort()
    const upd = unique(f.rows.map((r) => r.UpdateTime ?? '—')).sort()
    p(`| ${sys} | ${ds} | ${f.rows.length} | ${src.join('<br>')} | ${upd.join('<br>')} | ${f.downloadedAt} |`)
  }
}
{
  const f = loadRaw<any>('TRTC_NTMC', 'TransferStations')
  p(`| TRTC_NTMC | TransferStations | ${f.rows.length} | — | — | ${f.downloadedAt} |`)
}
p()

// ---------- B. 路線範圍 ----------
p('## B. 路線與行駛路線')
p()
p('| 系統 | 路線 | 名稱 | 行駛路線（RouteID：名稱） | 範圍 |')
p('|---|---|---|---|---|')
for (const sys of SYSTEMS) {
  const routes = loadRaw<any>(sys, 'Route').rows
  for (const l of loadRaw<any>(sys, 'Line').rows) {
    const rs = unique(
      routes.filter((r) => r.LineID === l.LineID).map((r) => `${r.RouteID}：${r.RouteName.Zh_tw}`),
    )
    p(`| ${sys} | ${l.LineID} | ${l.LineName.Zh_tw} | ${rs.join('<br>')} | ${inScope(sys, l.LineID) ? '範圍內' : '**範圍外，略過**'} |`)
  }
}
p()

// ---------- 共用：時刻表彙整 ----------
type DayTag = string
interface Agg {
  first: number
  last: number
  count: number
  routes: Set<string>
}
// key: sys|line|station|dest -> dayTag -> Agg
const ttAgg = new Map<string, Map<DayTag, Agg>>()
const timeErrors: string[] = []
const orderErrors: string[] = []
const dayTagsByLine = new Map<string, Set<string>>()
const emptyRouteIds: string[] = []

for (const sys of SYSTEMS) {
  for (const r of loadRaw<TimetableRow>(sys, 'StationTimeTable').rows) {
    if (!inScope(sys, r.LineID)) continue
    if (!r.RouteID) emptyRouteIds.push(`${sys} ${r.LineID} ${r.StationID}`)
    const tag = r.ServiceDay?.ServiceTag || describeServiceDay(r.ServiceDay)
    const lineKey = `${sys}|${r.LineID}`
    if (!dayTagsByLine.has(lineKey)) dayTagsByLine.set(lineKey, new Set())
    dayTagsByLine.get(lineKey)!.add(tag)

    const sorted = [...r.Timetables].sort((a, b) => a.Sequence - b.Sequence)
    const mins: number[] = []
    for (const t of sorted) {
      const raw = t.DepartureTime ?? t.ArrivalTime ?? ''
      const m = toServiceMinutes(raw)
      if (m === null) {
        timeErrors.push(`${sys} ${r.RouteID} ${r.StationID}→${r.DestinationStaionID} ${tag} 第 ${t.Sequence} 班：「${raw}」`)
        continue
      }
      mins.push(m)
    }
    for (let i = 1; i < mins.length; i++) {
      if (mins[i] < mins[i - 1]) {
        orderErrors.push(
          `${sys} ${r.RouteID} ${r.StationID}${r.StationName.Zh_tw}→${r.DestinationStationName.Zh_tw} ${tag}：第 ${i} 班 ${formatServiceMinutes(mins[i - 1])} 之後是 ${formatServiceMinutes(mins[i])}`,
        )
      }
    }
    if (!mins.length) continue
    const key = `${sys}|${r.LineID}|${r.StationID}|${r.DestinationStaionID}`
    if (!ttAgg.has(key)) ttAgg.set(key, new Map())
    const byDay = ttAgg.get(key)!
    const a = byDay.get(tag) ?? { first: Infinity, last: -Infinity, count: 0, routes: new Set() }
    a.first = Math.min(a.first, ...mins)
    a.last = Math.max(a.last, ...mins)
    a.count += mins.length
    a.routes.add(r.RouteID || '（空白）')
    byDay.set(tag, a)
  }
}

// 首末班
const flMap = new Map<string, FirstLastRow[]>()
for (const sys of SYSTEMS) {
  for (const r of loadRaw<FirstLastRow>(sys, 'FirstLastTimetable').rows) {
    if (!inScope(sys, r.LineID)) continue
    const key = `${sys}|${r.LineID}|${r.StationID}|${r.DestinationStaionID}`
    if (!flMap.has(key)) flMap.set(key, [])
    flMap.get(key)!.push(r)
  }
}

// 站名表
const stationName = new Map<string, string>()
for (const sys of SYSTEMS) {
  for (const s of loadRaw<any>(sys, 'Station').rows) stationName.set(s.StationID, s.StationName.Zh_tw)
}
const nm = (id: string) => `${id} ${stationName.get(id) ?? '（站名不明）'}`

// ---------- C. 每站每方向涵蓋 ----------
p('## C. 每條線、每站、每個方向的資料涵蓋')
p()
p('「時刻表」欄格式：班次數（首班–末班）。「首末班」欄為 FirstLastTimetable 的資料。時刻已換成營運日（00:30 仍顯示 00:30，但排序時視為當晚）。')
p()
for (const sys of SYSTEMS) {
  for (const line of loadRaw<StationOfLineRow>(sys, 'StationOfLine').rows) {
    if (!inScope(sys, line.LineID)) continue
    const tags = [...(dayTagsByLine.get(`${sys}|${line.LineID}`) ?? [])].sort()
    p(`### ${sys} ${line.LineID}`)
    p()
    if (!tags.length) p('**這條線沒有任何逐班時刻表（StationTimeTable）。**\n')
    p(`| 車站 | 往 | ${tags.map((t) => `時刻表：${t}`).join(' | ')}${tags.length ? ' | ' : ''}首末班（FirstLastTimetable） |`)
    p(`|---|---|${tags.map(() => '---|').join('')}---|`)
    const stations = [...line.Stations].sort((a, b) => a.Sequence - b.Sequence)
    for (const st of stations) {
      const dests = unique(
        [...ttAgg.keys(), ...flMap.keys()]
          .filter((k) => k.startsWith(`${sys}|${line.LineID}|${st.StationID}|`))
          .map((k) => k.split('|')[3]),
      ).sort()
      if (!dests.length) {
        p(`| ${nm(st.StationID)} | **無任何方向的資料** | ${tags.map(() => '').join(' | ')}${tags.length ? ' | ' : ''} |`)
        continue
      }
      for (const d of dests) {
        const key = `${sys}|${line.LineID}|${st.StationID}|${d}`
        const byDay = ttAgg.get(key)
        const cells = tags.map((t) => {
          const a = byDay?.get(t)
          return a ? `${a.count}（${formatServiceMinutes(a.first)}–${formatServiceMinutes(a.last)}）` : '無'
        })
        const fl = flMap.get(key)
        const flCell = fl
          ? fl.map((r) => `${r.FirstTrainTime}–${r.LastTrainTime}（${describeServiceDay(r.ServiceDay)}）`).join('<br>')
          : '無'
        p(`| ${nm(st.StationID)} | ${nm(d)} | ${cells.join(' | ')}${tags.length ? ' | ' : ''}${flCell} |`)
      }
    }
    p()
  }
}

// ---------- D. 首末班 vs 時刻表 ----------
p('## D. 首末班車資料與時刻表第一班、最後一班比對')
p()
const mismatches: string[] = []
const flOnly: string[] = []
const ttOnly: string[] = []
/** 首末班資料若涵蓋全週，就與每一種時刻表營運日比對；否則只比 ServiceTag 相同的。 */
const dayMatches = (fl: ServiceDay, tag: string): boolean =>
  (fl.Monday && fl.Saturday && fl.Sunday) || (fl.ServiceTag ?? '') === tag
for (const [key, rows] of flMap) {
  const [sys, line, st, d] = key.split('|')
  const byDay = ttAgg.get(key)
  if (!byDay) {
    if ((dayTagsByLine.get(`${sys}|${line}`)?.size ?? 0) > 0) flOnly.push(`${nm(st)} 往 ${nm(d)}`)
    continue
  }
  for (const fl of rows) {
    const f = toServiceMinutes(fl.FirstTrainTime)
    const l = toServiceMinutes(fl.LastTrainTime)
    for (const [tag, a] of byDay) {
      if (!dayMatches(fl.ServiceDay, tag)) continue
      const diffs: string[] = []
      if (f !== a.first) diffs.push(`首班 首末班資料 ${fl.FirstTrainTime} ≠ 時刻表 ${formatServiceMinutes(a.first)}`)
      if (l !== a.last) diffs.push(`末班 首末班資料 ${fl.LastTrainTime} ≠ 時刻表 ${formatServiceMinutes(a.last)}`)
      if (diffs.length) mismatches.push(`| ${line} | ${nm(st)} | ${nm(d)} | ${tag} | ${diffs.join('<br>')} |`)
    }
  }
}
for (const key of ttAgg.keys()) {
  if (!flMap.has(key)) {
    const [, , st, d] = key.split('|')
    ttOnly.push(`${nm(st)} 往 ${nm(d)}（${[...ttAgg.get(key)!.values()].flatMap((a) => [...a.routes]).filter((v, i, xs) => xs.indexOf(v) === i).join('、')}）`)
  }
}
p(`### D-1. 不一致：${mismatches.length} 筆`)
p()
if (mismatches.length) {
  p('| 路線 | 車站 | 往 | 時刻表營運日 | 差異 |')
  p('|---|---|---|---|---|')
  mismatches.forEach((m) => p(m))
}
p()
p(`### D-2. 有首末班資料、但時刻表沒有這個終點（只計有時刻表的路線）：${flOnly.length} 筆`)
p()
flOnly.forEach((x) => p(`- ${x}`))
p()
p(`### D-3. 時刻表有這個終點、但首末班資料沒有：${ttOnly.length} 筆`)
p()
ttOnly.forEach((x) => p(`- ${x}`))
p()

// ---------- E. 時刻格式與順序 ----------
p('## E. 時刻格式與遞增檢查')
p()
p(`- 時刻格式錯誤：${timeErrors.length} 筆`)
timeErrors.slice(0, 50).forEach((x) => p(`  - ${x}`))
p(`- 依發車順序（Sequence）排列後時刻倒退：${orderErrors.length} 筆`)
orderErrors.slice(0, 50).forEach((x) => p(`  - ${x}`))
p(`- RouteID 空白的時刻表：${emptyRouteIds.length} 筆`)
emptyRouteIds.slice(0, 50).forEach((x) => p(`  - ${x}`))
p()

// ---------- F. 班距 ----------
p('## F. 班距（Frequency）')
p()
p('| 系統 | 行駛路線 | 營運日 | 營運時間 | 班距（分） |')
p('|---|---|---|---|---|')
for (const sys of SYSTEMS) {
  for (const f of loadRaw<any>(sys, 'Frequency').rows) {
    if (!inScope(sys, f.LineID)) continue
    const hw = [...f.Headways]
      .sort((a: any, b: any) => (toServiceMinutes(a.StartTime) ?? 0) - (toServiceMinutes(b.StartTime) ?? 0))
      .map((h: any) => `${h.StartTime}–${h.EndTime}：${h.MinHeadwayMins}–${h.MaxHeadwayMins}${h.PeakFlag === '1' ? '（尖峰）' : ''}`)
    p(`| ${sys} | ${f.RouteID} | ${describeServiceDay(f.ServiceDay)} | ${f.OperationTime.StartTime}–${f.OperationTime.EndTime} | ${hw.join('<br>')} |`)
  }
}
p()

// ---------- G. 站間行車時間 ----------
p('## G. 站間行車時間（S2STravelTime）')
p()
p('欄位說明（官方 OpenAPI）：`RunTime` 站間行駛時間（秒）、`StopTime` 起站停靠時間（秒）。')
p()
p('| 系統 | 行駛路線 | 段數 | 資料提供的方向 | 範圍（秒） | 缺少的相鄰站段 |')
p('|---|---|---|---|---|---|')
const s2sMissing: string[] = []
for (const sys of SYSTEMS) {
  const s2s = loadRaw<S2SRow>(sys, 'S2STravelTime').rows
  for (const route of loadRaw<StationOfRouteRow>(sys, 'StationOfRoute').rows) {
    if (!inScope(sys, route.LineID) || route.Direction !== 0) continue
    const ids = [...route.Stations].sort((a, b) => a.Sequence - b.Sequence).map((s) => s.StationID)
    const rec = s2s.find((x) => x.RouteID === route.RouteID)
    const tts = rec?.TravelTimes ?? []
    const has = (a: string, b: string) => tts.find((t) => t.FromStationID === a && t.ToStationID === b)
    const missing: string[] = []
    let fwd = 0
    let back = 0
    for (let i = 0; i + 1 < ids.length; i++) {
      const f = has(ids[i], ids[i + 1])
      const b = has(ids[i + 1], ids[i])
      if (f) fwd++
      if (b) back++
      if (!f && !b) missing.push(`${nm(ids[i])}–${nm(ids[i + 1])}`)
    }
    s2sMissing.push(...missing.map((m) => `${route.RouteID}：${m}`))
    const dir = !rec ? '無資料' : fwd && back ? '雙向' : back ? `只有 ${nm(ids.at(-1)!)} 往 ${nm(ids[0])} 方向` : `只有 ${nm(ids[0])} 往 ${nm(ids.at(-1)!)} 方向`
    const run = tts.map((t) => t.RunTime)
    const stop = tts.map((t) => t.StopTime)
    const range = tts.length ? `行駛 ${Math.min(...run)}–${Math.max(...run)}<br>停靠 ${Math.min(...stop)}–${Math.max(...stop)}` : '—'
    p(`| ${sys} | ${route.RouteID} | ${tts.length}／應有 ${ids.length - 1} | ${dir} | ${range} | ${missing.join('<br>') || '無'} |`)
  }
}
p()

// ---------- H. 轉乘 ----------
p('## H. 轉乘')
p()
const transfers: (TransferRow & { sys: string })[] = []
for (const sys of SYSTEMS) {
  for (const t of loadRaw<TransferRow>(sys, 'LineTransfer').rows) transfers.push({ ...t, sys })
}
const lineSystem = (lineId: string) =>
  Object.entries(IN_SCOPE_LINES).find(([, ls]) => ls.includes(lineId))?.[0]
p('### H-1. LineTransfer 全部轉乘資料')
p()
p('| 來源 | 從 | 到 | 站內／站外 | 轉乘時間（分） | 範圍 |')
p('|---|---|---|---|---|---|')
for (const t of transfers) {
  const ok = lineSystem(t.FromLineID) && lineSystem(t.ToLineID)
  p(`| ${t.sys} | ${t.FromLineID} ${nm(t.FromStationID)} | ${t.ToLineID} ${nm(t.ToStationID)} | ${t.IsOnSiteTransfer === 1 ? '站內' : '**站外**'} | ${t.TransferTime} | ${ok ? '範圍內' : '範圍外'} |`)
}
p()

// 轉乘站候選：同名站、共站資料、LineTransfer、分岔站
p('### H-2. 每個轉乘站是否有轉乘時間')
p()
p('候選轉乘站來源：（1）不同路線但站名相同（2）TDX 共站資料 TransferStations（3）LineTransfer 本身（4）分岔站。')
p()
const allStations: { sys: string; line: string; id: string; name: string }[] = []
for (const sys of SYSTEMS) {
  for (const l of loadRaw<StationOfLineRow>(sys, 'StationOfLine').rows) {
    if (!inScope(sys, l.LineID)) continue
    for (const s of l.Stations) allStations.push({ sys, line: l.LineID, id: s.StationID, name: s.StationName.Zh_tw })
  }
}
const pairKey = (a: string, b: string) => [a, b].sort().join('~')
const candidates = new Map<string, Set<string>>() // pairKey -> sources
const addCand = (a: string, b: string, src: string) => {
  const k = pairKey(a, b)
  if (!candidates.has(k)) candidates.set(k, new Set())
  candidates.get(k)!.add(src)
}
for (let i = 0; i < allStations.length; i++) {
  for (let j = i + 1; j < allStations.length; j++) {
    const a = allStations[i]
    const b = allStations[j]
    if (a.line !== b.line && a.name === b.name) addCand(a.id, b.id, '同名')
  }
}
for (const ts of loadRaw<any>('TRTC_NTMC', 'TransferStations').rows) {
  const ids = ts.Stations.map((s: any) => s.StationID)
  for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) addCand(ids[i], ids[j], '共站資料')
}
for (const t of transfers) {
  if (lineSystem(t.FromLineID) && lineSystem(t.ToLineID)) addCand(t.FromStationID, t.ToStationID, 'LineTransfer')
}
p('| 車站 A | 車站 B | 來源 | A→B（分） | B→A（分） | 站內／站外 |')
p('|---|---|---|---|---|---|')
const missingTransfers: string[] = []
for (const [k, srcs] of [...candidates].sort()) {
  const [a, b] = k.split('~')
  const ab = transfers.filter((t) => t.FromStationID === a && t.ToStationID === b)
  const ba = transfers.filter((t) => t.FromStationID === b && t.ToStationID === a)
  const fmt = (xs: typeof transfers) => (xs.length ? unique(xs.map((x) => `${x.TransferTime}（${x.sys}）`)).join('、') : '**缺**')
  const onsite = unique([...ab, ...ba].map((x) => (x.IsOnSiteTransfer === 1 ? '站內' : '站外')))
  if (!ab.length || !ba.length) missingTransfers.push(`${nm(a)} ↔ ${nm(b)}`)
  p(`| ${nm(a)} | ${nm(b)} | ${[...srcs].join('、')} | ${fmt(ab)} | ${fmt(ba)} | ${onsite.join('、') || '—'} |`)
}
p()
p('分岔站（同一站、同一路線代碼，不同行駛路線之間換車）：')
p()
for (const t of transfers.filter((t) => t.FromStationID === t.ToStationID)) {
  p(`- ${t.FromLineID} ${nm(t.FromStationID)}：${t.TransferTime} 分（${t.sys}）`)
}
p()

// ---------- 摘要 ----------
const summary = [
  `首末班與時刻表不一致：${mismatches.length} 筆`,
  `時刻格式錯誤：${timeErrors.length} 筆；時刻倒退：${orderErrors.length} 筆`,
  `站間行車時間缺少的相鄰站段：${s2sMissing.length ? s2sMissing.join('；') : '無'}`,
  `缺少轉乘時間（任一方向）：${missingTransfers.length ? missingTransfers.join('；') : '無'}`,
]
out.splice(4, 0, '## 摘要', '', ...summary.map((s) => `- ${s}`), '')

writeFileSync(join(ROOT, 'docs', 'data-inspection.md'), out.join('\n') + '\n')
console.log(summary.join('\n'))
console.log('已寫入 docs/data-inspection.md')
