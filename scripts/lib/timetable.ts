/**
 * 由 TDX 原始資料建立 timetable.json。
 * 檢查：營運日分類、時間格式、時刻遞增、車站與終點是否在路網中、每站每種班表都有資料。
 * 有問題記進 errors；已知的例外（起站＝終點站的資料）排除並記進 notes。
 */
import { toServiceMinutes } from '../../src/lib/time.ts'
import type { DayTypeId } from '../../src/lib/serviceDay.ts'
import type { Network } from '../../src/types/network.ts'
import type { Headway } from '../../src/types/schedule.ts'
import type { StationTimetable, TimetableDirection, TimetableFile } from '../../src/types/timetable.ts'
import { IN_SCOPE_LINES, loadRaw, type ServiceDay } from './raw.ts'

interface RawTimetable {
  RouteID: string
  LineID: string
  StationID: string
  DestinationStaionID: string
  Timetables: { Sequence: number; DepartureTime?: string; ArrivalTime?: string }[]
  ServiceDay: ServiceDay
  SrcUpdateTime: string
}
interface RawFirstLast {
  LineID: string
  StationID: string
  DestinationStaionID: string
  FirstTrainTime: string
  LastTrainTime: string
  ServiceDay: ServiceDay
  SrcUpdateTime: string
}
interface RawFrequency {
  LineID: string
  RouteID: string
  ServiceDay: ServiceDay
  Headways: { StartTime: string; EndTime: string; MinHeadwayMins: number; MaxHeadwayMins: number }[]
  SrcUpdateTime: string
}

const DAY_ORDER: DayTypeId[] = ['weekday', 'holiday', 'saturday', 'sunday']

/** ServiceTag 與實際適用星期要對得上，否則報錯（不憑標籤猜）。 */
const TAGS: Record<string, { id: DayTypeId; days: string }> = {
  平日: { id: 'weekday', days: '1111100-' },
  假日: { id: 'holiday', days: '00000111' },
  週六: { id: 'saturday', days: '00000100' },
  週日: { id: 'sunday', days: '00000011' },
}
const dayBits = (d: ServiceDay) =>
  [d.Monday, d.Tuesday, d.Wednesday, d.Thursday, d.Friday, d.Saturday, d.Sunday, d.NationalHolidays]
    .map((x) => (x ? '1' : '0'))
    .join('')

export function classifyDay(d: ServiceDay, where: string, errors: string[]): DayTypeId | null {
  const tag = TAGS[d.ServiceTag ?? '']
  if (!tag) {
    errors.push(`${where}：未知的營運日標籤「${d.ServiceTag}」`)
    return null
  }
  const bits = dayBits(d)
  const ok = [...tag.days].every((c, i) => c === '-' || c === bits[i])
  if (!ok) {
    errors.push(`${where}：營運日標籤「${d.ServiceTag}」和適用星期 ${bits} 不一致`)
    return null
  }
  return tag.id
}

/**
 * 使用者決定（2026-12-16）：環狀線假日往大坪林，時刻表在末班之後多出的班次拿掉。
 * 原因：官網時刻表 PDF 和 TDX 首末班資料的末班一致（頭前庄 00:04），TDX 時刻表卻多出幾班，
 * 而且各站前後接不起來（見 docs/check-times.md）。這裡以 TDX 首末班資料的末班為上限。
 */
const TRIM_AFTER_FIRSTLAST_LAST: { system: string; lineId: string; dest: string; day: DayTypeId }[] = [
  { system: 'NTMC', lineId: 'Y', dest: 'Y07', day: 'holiday' },
]

const encode = (sorted: number[]) => sorted.map((v, i) => (i === 0 ? v : v - sorted[i - 1]))
const date = (iso: string) => iso.slice(0, 10)

export function buildTimetable(network: Network, errors: string[], notes: string[]): TimetableFile {
  const codeLine = new Map<string, string>()
  for (const s of network.stations) for (const c of s.codes) codeLine.set(c.code, c.lineId)
  const stations: Record<string, StationTimetable> = {}

  for (const [system, lineIds] of Object.entries(IN_SCOPE_LINES)) {
    const tt = loadRaw<RawTimetable>(system, 'StationTimeTable').rows.filter((r) => lineIds.includes(r.LineID))
    const linesWithTimetable = new Set(tt.map((r) => r.LineID))
    const ttDate = tt.length ? date(tt.map((r) => r.SrcUpdateTime).sort().at(-1)!) : ''

    const fl = loadRaw<RawFirstLast>(system, 'FirstLastTimetable').rows
    const trimRules = TRIM_AFTER_FIRSTLAST_LAST.filter((t) => t.system === system)

    // 逐班時刻
    const acc = new Map<string, Map<DayTypeId, number[]>>() // code|dest -> day -> times
    let excluded = 0
    for (const r of tt) {
      const where = `${system} ${r.RouteID} ${r.StationID}→${r.DestinationStaionID}`
      if (!codeLine.has(r.StationID)) errors.push(`${where}：車站不在路網中`)
      if (!codeLine.has(r.DestinationStaionID)) errors.push(`${where}：終點不在路網中`)
      if (r.StationID === r.DestinationStaionID) {
        excluded++
        continue
      }
      const day = classifyDay(r.ServiceDay, where, errors)
      if (!day) continue
      const sorted = [...r.Timetables].sort((a, b) => a.Sequence - b.Sequence)
      const mins: number[] = []
      for (const t of sorted) {
        const raw = t.DepartureTime ?? t.ArrivalTime ?? ''
        const m = toServiceMinutes(raw)
        if (m === null) errors.push(`${where} ${r.ServiceDay.ServiceTag} 第 ${t.Sequence} 班：時間格式錯誤「${raw}」`)
        else {
          if (mins.length && m < mins.at(-1)!) {
            errors.push(`${where} ${r.ServiceDay.ServiceTag} 第 ${t.Sequence} 班：時刻沒有遞增（${raw}）`)
          }
          mins.push(m)
        }
      }
      const key = `${r.StationID}|${r.DestinationStaionID}`
      if (!acc.has(key)) acc.set(key, new Map())
      const byDay = acc.get(key)!
      byDay.set(day, [...(byDay.get(day) ?? []), ...mins])
    }
    if (excluded) notes.push(`${system}：排除 ${excluded} 筆「起站＝終點站」的時刻表（不是發車資料）`)

    for (const [key, byDay] of acc) {
      const [code, dest] = key.split('|')
      const lineId = codeLine.get(code)
      if (!lineId) continue
      const st = (stations[code] ??= { lineId, dayTypes: [], kind: 'timetable', dataDate: ttDate, dirs: [] })
      const meta = network.destinations[code]?.find((d) => d.dest === dest)
      if (!meta) {
        errors.push(`${code}→${dest}：路網沒有這個終點方向`)
        continue
      }
      const dir: TimetableDirection = { dest, direction: meta.direction, shortTurn: meta.shortTurn, days: {} }
      for (const [day, times] of byDay) {
        const sorted = [...times].sort((a, b) => a - b)
        let uniq = sorted.filter((v, i) => i === 0 || v !== sorted[i - 1])
        if (uniq.length !== sorted.length) {
          notes.push(`${code}→${dest} ${day}：不同行駛路線有 ${sorted.length - uniq.length} 個相同發車時刻，合併為一班`)
        }
        if (trimRules.some((t) => t.lineId === lineId && t.dest === dest && t.day === day)) {
          const row = fl.find((r) => r.StationID === code && r.DestinationStaionID === dest)
          const last = row ? toServiceMinutes(row.LastTrainTime) : null
          if (last === null) errors.push(`${code}→${dest} ${day}：要以首末班資料修正末班，但找不到首末班資料`)
          else {
            const removed = uniq.filter((t) => t > last)
            if (removed.length) {
              const fmt = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
              notes.push(`${code}→${dest} ${day}：依首末班資料末班 ${fmt(last)}，拿掉之後的 ${removed.length} 班（${removed.map(fmt).join('、')}）`)
              uniq = uniq.filter((t) => t <= last)
            }
          }
        }
        dir.days[day] = encode(uniq)
      }
      st.dirs.push(dir)
    }

    // 只有班距的路線：首末班取 FirstLastTimetable，班距取 Frequency
    const freq = loadRaw<RawFrequency>(system, 'Frequency').rows
    for (const lineId of lineIds.filter((l) => !linesWithTimetable.has(l))) {
      const headways: Partial<Record<DayTypeId, Headway[]>> = {}
      const routeFreq = freq.filter((f) => f.LineID === lineId)
      if (!routeFreq.length) errors.push(`${system} ${lineId}：沒有逐班時刻，也沒有班距`)
      for (const f of routeFreq) {
        const day = classifyDay(f.ServiceDay, `${system} ${f.RouteID} 班距`, errors)
        if (!day) continue
        const list = f.Headways.filter((h) => h.MaxHeadwayMins > 0)
          .map((h) => ({ start: h.StartTime, end: h.EndTime === '00:00' ? '24:00' : h.EndTime, min: h.MinHeadwayMins, max: h.MaxHeadwayMins }))
          .sort((a, b) => (toServiceMinutes(a.start) ?? 0) - (toServiceMinutes(b.start) ?? 0))
        headways[day] = [...(headways[day] ?? []), ...list]
      }
      const dayTypes = DAY_ORDER.filter((d) => headways[d])
      const flDate = date(fl.filter((r) => r.LineID === lineId).map((r) => r.SrcUpdateTime).sort().at(-1) ?? '')
      for (const r of fl.filter((x) => x.LineID === lineId)) {
        const where = `${system} 首末班 ${r.StationID}→${r.DestinationStaionID}`
        const first = toServiceMinutes(r.FirstTrainTime)
        const last = toServiceMinutes(r.LastTrainTime)
        if (first === null || last === null) {
          errors.push(`${where}：時間格式錯誤`)
          continue
        }
        if (r.StationID === r.DestinationStaionID) continue
        const meta = network.destinations[r.StationID]?.find((d) => d.dest === r.DestinationStaionID)
        if (!meta) {
          errors.push(`${where}：路網沒有這個終點方向`)
          continue
        }
        const st = (stations[r.StationID] ??= { lineId, dayTypes, kind: 'frequency', dataDate: flDate, dirs: [], headways })
        st.dirs.push({ dest: r.DestinationStaionID, direction: meta.direction, shortTurn: meta.shortTurn, days: {}, firstLast: { first, last } })
      }
    }
  }

  // 整理：方向排序、每站的班表種類；檢查每站每種班表都有資料
  for (const [code, lineId] of codeLine) {
    const st = stations[code]
    if (!st) {
      errors.push(`${code}：沒有任何時刻或首末班資料`)
      continue
    }
    if (st.lineId !== lineId) errors.push(`${code}：路線不一致`)
    st.dirs.sort((a, b) => a.direction - b.direction || Number(a.shortTurn) - Number(b.shortTurn) || a.dest.localeCompare(b.dest))
    if (st.kind === 'timetable') {
      const lineDays = new Set<DayTypeId>()
      for (const s of Object.values(stations)) {
        if (s.lineId === lineId && s.kind === 'timetable') s.dirs.forEach((d) => Object.keys(d.days).forEach((k) => lineDays.add(k as DayTypeId)))
      }
      st.dayTypes = DAY_ORDER.filter((d) => lineDays.has(d))
      for (const d of st.dayTypes) {
        if (!st.dirs.some((x) => x.days[d]?.length)) errors.push(`${code}：${d} 班表沒有任何方向的時刻`)
      }
    }
  }

  return { generatedAt: new Date().toISOString(), stations }
}
