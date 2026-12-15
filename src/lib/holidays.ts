import raw from '../config/holidays.json'
import type { HolidayCalendar } from './serviceDay.ts'

interface HolidayConfig {
  coverage: { from: string; to: string }
  holidays: { date: string; name: string }[]
  workdays: { date: string; name: string }[]
}
const config = raw as HolidayConfig

/** 國定假日設定（來源：行政院人事行政總處辦公日曆表，由 scripts/convert.ts 產生） */
export const HOLIDAY_CALENDAR: HolidayCalendar = {
  holidays: new Set(config.holidays.map((h) => h.date)),
  workdays: new Set(config.workdays.map((h) => h.date)),
}

export const HOLIDAY_COVERAGE = config.coverage

/** 日期是否在國定假日資料涵蓋範圍內 */
export function holidayCovered(date: string): boolean {
  return date >= config.coverage.from && date <= config.coverage.to
}
