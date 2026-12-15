/** 時刻表的純函式：解碼、下一班、末班倒數、依小時分組、組出車站面板要顯示的資料。 */
import type { DayTypeId } from './serviceDay.ts'
import { formatServiceMinutes } from './time.ts'
import type { DirectionSchedule, HourRow, LineSchedule } from '../types/schedule.ts'
import type { StationTimetable } from '../types/timetable.ts'

/** 末班車倒數只在 60 分鐘內顯示 */
export const COUNTDOWN_WINDOW = 60

/** 差分編碼還原成營運日分鐘數 */
export function decodeTimes(encoded: number[]): number[] {
  const out: number[] = []
  for (const [i, v] of encoded.entries()) out.push(i === 0 ? v : out[i - 1] + v)
  return out
}

/** 現在（營運日分鐘數）之後的 n 班，含同一分鐘發車的那班 */
export function nextDepartures(times: number[], now: number, n = 3): number[] {
  return times.filter((t) => t >= now).slice(0, n)
}

/**
 * 末班車倒數：
 * - 末班已開出（現在 > 末班）→ 'departed'
 * - 60 分鐘內 → 剩餘分鐘數（0 表示這一分鐘發車）
 * - 其他 → null
 */
export function lastTrainCountdown(last: number, now: number): number | 'departed' | null {
  if (now > last) return 'departed'
  const left = last - now
  return left <= COUNTDOWN_WINDOW ? left : null
}

/** 依小時分組；營運日分鐘數 1470 會歸在「00」時，排在 23 時之後 */
export function groupByHour(times: number[]): HourRow[] {
  const rows: HourRow[] = []
  times.forEach((t, i) => {
    const hourKey = Math.floor(t / 60)
    const hour = String(hourKey % 24).padStart(2, '0')
    let row = rows.at(-1)
    if (!row || row.hour !== hour) {
      row = { hour, items: [] }
      rows.push(row)
    }
    const mark = i === 0 ? 'first' : i === times.length - 1 ? 'last' : undefined
    row.items.push({ text: String(t % 60).padStart(2, '0'), mark })
  })
  return rows
}

export interface ScheduleContext {
  /** 選的班表 */
  day: DayTypeId
  /** 是否就是今天適用的班表 */
  isToday: boolean
  /** 現在的營運日分鐘數 */
  now: number
  nameOf: (code: string) => string
}

/** 組出車站面板某一條路線的時刻資料 */
export function buildLineSchedule(code: string, tt: StationTimetable | undefined, ctx: ScheduleContext): LineSchedule {
  if (!tt) {
    return { code, lineId: '', dayTypes: [], status: 'none', directions: [], headways: null, dataDate: null }
  }
  const fmt = formatServiceMinutes
  const directions: DirectionSchedule[] = []
  for (const d of tt.dirs) {
    const base = {
      destCode: d.dest,
      destName: ctx.nameOf(d.dest),
      headsign: `往${ctx.nameOf(d.dest)}`,
      shortTurn: d.shortTurn,
      direction: d.direction,
    }
    if (tt.kind === 'frequency') {
      directions.push({
        ...base,
        first: d.firstLast ? fmt(d.firstLast.first) : null,
        last: d.firstLast ? fmt(d.firstLast.last) : null,
        next: null,
        lastCountdown: null,
        hours: null,
      })
      continue
    }
    const encoded = d.days[ctx.day]
    if (!encoded?.length) continue // 這個終點在這種班表沒有班次（例：區間車只有平日）
    const times = decodeTimes(encoded)
    directions.push({
      ...base,
      first: fmt(times[0]),
      last: fmt(times.at(-1)!),
      next: ctx.isToday ? nextDepartures(times, ctx.now).map(fmt) : null,
      lastCountdown: ctx.isToday ? lastTrainCountdown(times.at(-1)!, ctx.now) : null,
      hours: groupByHour(times),
    })
  }
  return {
    code,
    lineId: tt.lineId,
    dayTypes: tt.dayTypes,
    status: directions.length === 0 ? 'none' : tt.kind === 'frequency' ? 'frequency' : 'timetable',
    directions,
    headways: tt.kind === 'frequency' ? (tt.headways?.[ctx.day] ?? null) : null,
    dataDate: tt.dataDate || null,
  }
}
