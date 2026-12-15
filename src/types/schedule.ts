import type { DayTypeId } from '../lib/serviceDay.ts'

/** 車站面板顯示用的時刻資料（已整理好、可直接顯示）。 */

export interface HourRow {
  /** 顯示用的小時，例如 "06"、"00" */
  hour: string
  items: { text: string; mark?: 'first' | 'last' }[]
}

export interface Headway {
  start: string
  end: string
  min: number
  max: number
}

export interface DirectionSchedule {
  destCode: string
  destName: string
  /** 「往淡水」 */
  headsign: string
  shortTurn: boolean
  direction: 0 | 1
  first: string | null
  last: string | null
  /** 接下來 3 班；只有查看今天適用的班表時才有 */
  next: string[] | null
  /** 末班車倒數：60 分鐘內給分鐘數；已開出為 'departed'；其他為 null */
  lastCountdown: number | 'departed' | null
  /** 全日時刻表（依小時）；只有班距的路線為 null */
  hours: HourRow[] | null
}

export interface LineSchedule {
  code: string
  lineId: string
  dayTypes: DayTypeId[]
  /** timetable：有逐班時刻；frequency：只有班距；none：無資料 */
  status: 'timetable' | 'frequency' | 'none'
  directions: DirectionSchedule[]
  /** 只有班距時的班距表 */
  headways: Headway[] | null
  /** 資料日期（顯示用） */
  dataDate: string | null
}

/** 從起點到某站的分鐘數；null 表示無資料。 */
export interface TravelResult {
  stationId: string
  minutes: number | null
  /** 最快走法 */
  fastest: TravelPlan | null
  /** 最少轉乘；與最快相同時為 null */
  fewestTransfers: TravelPlan | null
}

export interface TravelPlan {
  minutes: number
  transfers: number
  /** 路線說明，例如「搭 板南線 往南港展覽館 → 忠孝復興 轉 文湖線」 */
  steps: string[]
}
