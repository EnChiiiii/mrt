/** 讀取 data/raw/ 的 TDX 原始資料，供檢查與轉換腳本共用。 */
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
export const RAW_DIR = join(ROOT, 'data', 'raw')

export interface Name {
  Zh_tw: string
  En: string
}

export interface ServiceDay {
  ServiceTag?: string
  Monday: boolean
  Tuesday: boolean
  Wednesday: boolean
  Thursday: boolean
  Friday: boolean
  Saturday: boolean
  Sunday: boolean
  NationalHolidays: boolean
}

export interface RawFile<T> {
  system: string
  dataset: string
  downloadedAt: string
  rows: T[]
}

export function loadRaw<T = any>(system: string, dataset: string): RawFile<T> {
  const file = join(RAW_DIR, system, `${dataset}.json`)
  if (!existsSync(file)) throw new Error(`缺少 ${system}/${dataset}，請先執行下載腳本`)
  return JSON.parse(readFileSync(file, 'utf8')) as RawFile<T>
}

/** 範圍內的路線：北捷全部路線 + 新北捷運的環狀線。 */
export const IN_SCOPE_LINES: Record<string, string[]> = {
  TRTC: ['BL', 'BR', 'G', 'O', 'R'],
  NTMC: ['Y'],
}

const DAY_KEYS = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
  'NationalHolidays',
] as const
const DAY_LABELS = ['一', '二', '三', '四', '五', '六', '日', '國定假日']

/** 把 ServiceDay 寫成人看得懂的字串，例如「平日（一二三四五）」。 */
export function describeServiceDay(d: ServiceDay | undefined): string {
  if (!d) return '（無）'
  const days = DAY_KEYS.map((k, i) => (d[k] ? DAY_LABELS[i] : '')).filter(Boolean)
  return `${d.ServiceTag || '（無標籤）'}（${days.join('、')}）`
}
