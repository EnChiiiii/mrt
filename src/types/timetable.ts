import type { DayTypeId } from '../lib/serviceDay.ts'
import type { Headway } from './schedule.ts'

/** public/data/timetable.json 的格式。時刻都是「營運日分鐘數」（00:30 → 1470）。 */

export interface TimetableDirection {
  /** 終點站代碼 */
  dest: string
  direction: 0 | 1
  shortTurn: boolean
  /** 各班表的發車時刻，差分編碼：第一個是實際分鐘數，之後每個是和前一班的差 */
  days: Partial<Record<DayTypeId, number[]>>
  /** 只有班距的路線：首末班（取自 FirstLastTimetable，不分平假日） */
  firstLast?: { first: number; last: number }
}

export interface StationTimetable {
  lineId: string
  dayTypes: DayTypeId[]
  /** timetable：有逐班時刻；frequency：只有班距 */
  kind: 'timetable' | 'frequency'
  /** 資料來源更新日期 YYYY-MM-DD */
  dataDate: string
  dirs: TimetableDirection[]
  /** 只有班距的路線：各班表的班距 */
  headways?: Partial<Record<DayTypeId, Headway[]>>
}

export interface TimetableFile {
  generatedAt: string
  /** key：車站代碼 */
  stations: Record<string, StationTimetable>
}
