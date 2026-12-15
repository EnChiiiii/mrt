/**
 * ⚠ 階段 1 示意用的假資料，全部集中在這個檔案。
 * 規則（CLAUDE.md）：時刻一律 88:88，分鐘數一律 88，畫面上方固定顯示「示意資料」。
 * 階段 2、3 換成真資料後要刪除這個檔案；正式打包時若仍存在就讓打包失敗。
 */
import type { DayTypeId } from '../lib/serviceDay.ts'
import type { Network } from '../types/network.ts'
import type { DirectionSchedule, HourRow, LineSchedule, TravelResult } from '../types/schedule.ts'

export const IS_DEMO = true
export const DEMO_TIME = '88:88'
export const DEMO_MINUTES = 88

/** 示意情境：正常、載入中、無資料 */
export type DemoScenario = 'normal' | 'loading' | 'nodata'

/** 淡水信義線的班表分平日／週六／週日（見 docs/data-report.md 第 3 節），其他線分平日／假日 */
function dayTypesFor(lineId: string): DayTypeId[] {
  return lineId === 'R' ? ['weekday', 'saturday', 'sunday'] : ['weekday', 'holiday']
}

/** 文湖線沒有逐班時刻，只有班距 */
function hasTimetable(lineId: string): boolean {
  return lineId !== 'BR'
}

function demoHours(): HourRow[] {
  const hours = ['06', '07', '08', '09', '10', '11', '12', '13', '14', '15', '16', '17', '18', '19', '20', '21', '22', '23', '00']
  return hours.map((hour, i): HourRow => {
    const count = i === 0 || i === hours.length - 1 ? 3 : 8
    const items: HourRow['items'] = []
    for (let j = 0; j < count; j++) {
      const mark = i === 0 && j === 0 ? 'first' : i === hours.length - 1 && j === count - 1 ? 'last' : undefined
      items.push({ text: '88', mark })
    }
    return { hour, items }
  })
}

export function demoLineSchedule(
  network: Network,
  code: string,
  lineId: string,
  isToday: boolean,
  scenario: DemoScenario,
): LineSchedule {
  const nameOf = (c: string) =>
    network.stations.find((s) => s.codes.some((x) => x.code === c))?.nameZh ?? c
  if (scenario === 'nodata') {
    return { code, lineId, dayTypes: dayTypesFor(lineId), status: 'none', directions: [], headways: null, dataDate: null }
  }
  const timetable = hasTimetable(lineId)
  const directions: DirectionSchedule[] = (network.destinations[code] ?? []).map((d, i) => ({
    destCode: d.dest,
    destName: nameOf(d.dest),
    headsign: `往${nameOf(d.dest)}`,
    shortTurn: d.shortTurn,
    direction: d.direction,
    first: DEMO_TIME,
    last: DEMO_TIME,
    next: timetable && isToday ? [DEMO_TIME, DEMO_TIME, DEMO_TIME] : null,
    // 示意：第一個方向顯示倒數，第二個方向顯示「已開出」，讓兩種畫面都看得到
    lastCountdown: timetable && isToday ? (i === 0 ? DEMO_MINUTES : i === 1 ? 'departed' : null) : null,
    hours: timetable ? demoHours() : null,
  }))
  return {
    code,
    lineId,
    dayTypes: dayTypesFor(lineId),
    status: timetable ? 'timetable' : 'frequency',
    directions,
    headways: timetable
      ? null
      : [
          { start: '06:00', end: '07:00', min: DEMO_MINUTES, max: DEMO_MINUTES },
          { start: '07:00', end: '09:00', min: DEMO_MINUTES, max: DEMO_MINUTES },
          { start: '09:00', end: '17:00', min: DEMO_MINUTES, max: DEMO_MINUTES },
          { start: '17:00', end: '19:30', min: DEMO_MINUTES, max: DEMO_MINUTES },
          { start: '19:30', end: '24:00', min: DEMO_MINUTES, max: DEMO_MINUTES },
        ],
    dataDate: '示意資料',
  }
}

export function demoTravel(network: Network, originId: string, scenario: DemoScenario): TravelResult[] {
  return network.stations
    .filter((s) => s.id !== originId)
    .map((s, i) => {
      if (scenario === 'nodata') return { stationId: s.id, minutes: null, fastest: null, fewestTransfers: null }
      const fastest = { minutes: DEMO_MINUTES, transfers: 1, steps: ['（示意）搭乘 ○○線 往○○', '（示意）於 ○○ 站轉乘 ○○線', `抵達 ${s.nameZh}`] }
      // 示意：每 5 站有一站顯示「最快」和「最少轉乘」兩種走法
      const fewest = i % 5 === 0 ? { minutes: DEMO_MINUTES, transfers: 0, steps: ['（示意）搭乘 ○○線 往○○，不用轉乘', `抵達 ${s.nameZh}`] } : null
      return { stationId: s.id, minutes: DEMO_MINUTES, fastest, fewestTransfers: fewest }
    })
}
