import { SERVICE_DAY_CUTOFF_HOUR, TIMEZONE } from './constants.ts'

/** 班表的營運日類型。淡水信義線分平日／週六／週日，其他線分平日／假日。 */
export type DayTypeId = 'weekday' | 'holiday' | 'saturday' | 'sunday'

export const DAY_TYPE_LABEL: Record<DayTypeId, string> = {
  weekday: '平日',
  holiday: '假日',
  saturday: '週六',
  sunday: '週日',
}

export interface ServiceDayInfo {
  /** 營運日日期 YYYY-MM-DD（凌晨 03:00 前算前一天） */
  date: string
  /** 營運日是星期幾：0 日、1 一 … 6 六 */
  weekday: number
  /** 從營運日 00:00 起算的分鐘數（00:30 → 1470） */
  minutes: number
}

const formatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

/** 取得某個時間點在台北時區的營運日。不依賴裝置時區。 */
export function getServiceDay(now: Date): ServiceDayInfo {
  const parts = Object.fromEntries(formatter.formatToParts(now).map((p) => [p.type, p.value]))
  const y = Number(parts.year)
  const m = Number(parts.month)
  const d = Number(parts.day)
  const hour = Number(parts.hour)
  const minute = Number(parts.minute)
  // 用 UTC 日期物件只做「日期加減」，避免受裝置時區影響
  const calendar = new Date(Date.UTC(y, m - 1, d))
  let minutes = hour * 60 + minute
  if (hour < SERVICE_DAY_CUTOFF_HOUR) {
    calendar.setUTCDate(calendar.getUTCDate() - 1)
    minutes += 24 * 60
  }
  return {
    date: calendar.toISOString().slice(0, 10),
    weekday: calendar.getUTCDay(),
    minutes,
  }
}

/**
 * 依營運日決定要看哪一種班表。
 * available：這條線有的班表類型。holidays：國定假日日期集合（YYYY-MM-DD）。
 */
export function pickDayType(
  day: Pick<ServiceDayInfo, 'date' | 'weekday'>,
  available: DayTypeId[],
  holidays: ReadonlySet<string> = new Set(),
): DayTypeId {
  const isHoliday = holidays.has(day.date)
  if (available.includes('saturday') || available.includes('sunday')) {
    if (isHoliday || day.weekday === 0) return 'sunday'
    if (day.weekday === 6) return 'saturday'
    return 'weekday'
  }
  if (isHoliday || day.weekday === 0 || day.weekday === 6) return 'holiday'
  return 'weekday'
}
