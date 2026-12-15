import { SERVICE_DAY_CUTOFF_HOUR } from './constants.ts'

/**
 * 把 "HH:MM" 轉成「從營運日 00:00 起算的分鐘數」。
 * 03:00 以前的時刻屬於前一個營運日，所以加 24 小時：00:30 → 1470。
 * 格式錯誤時回傳 null（由呼叫端決定要報錯或顯示「無資料」）。
 */
export function toServiceMinutes(hhmm: string): number | null {
  const m = /^(\d{2}):(\d{2})$/.exec(hhmm)
  if (!m) return null
  const h = Number(m[1])
  const min = Number(m[2])
  if (h > 24 || min > 59 || (h === 24 && min !== 0)) return null
  const total = h * 60 + min
  return h < SERVICE_DAY_CUTOFF_HOUR ? total + 24 * 60 : total
}

/** 把營運日分鐘數轉回畫面顯示的 "HH:MM"：1470 → "00:30"。 */
export function formatServiceMinutes(minutes: number): string {
  const m = ((minutes % 1440) + 1440) % 1440
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}
