/**
 * 由官方辦公日曆 CSV（data/raw/holidays/{年}.csv）產生國定假日設定。
 * - holidays：放假、而且是國定假日或補假的日子（平日放假，或週末但有節日名稱）
 * - workdays：週末但要上班的補班日
 * 欄位：西元日期,星期,是否放假(2 放假 / 0 上班),備註
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { HOLIDAY_SOURCES } from '../download.ts'
import { RAW_DIR } from './raw.ts'

export interface HolidayConfig {
  source: string
  sourceUrl: string
  files: { year: number; title: string; url: string }[]
  /** 涵蓋範圍（含） */
  coverage: { from: string; to: string }
  holidays: { date: string; name: string }[]
  workdays: { date: string; name: string }[]
}

const WEEKEND = new Set(['六', '日'])

export function buildHolidays(errors: string[]): HolidayConfig {
  const holidays: HolidayConfig['holidays'] = []
  const workdays: HolidayConfig['workdays'] = []
  const years: number[] = []
  for (const src of HOLIDAY_SOURCES) {
    const file = join(RAW_DIR, 'holidays', `${src.year}.csv`)
    if (!existsSync(file)) {
      errors.push(`缺少國定假日資料 ${src.year}，請先執行下載`)
      continue
    }
    const text = readFileSync(file, 'utf8').replace(/^﻿/, '')
    const rows = text.split(/\r?\n/).slice(1).filter(Boolean)
    let count = 0
    for (const line of rows) {
      const [ymd, wd, off, note = ''] = line.split(',').map((x) => x.trim())
      if (!/^\d{8}$/.test(ymd) || !['0', '2'].includes(off)) {
        errors.push(`${src.year} 日曆格式無法辨識：「${line}」`)
        continue
      }
      count++
      const date = `${ymd.slice(0, 4)}-${ymd.slice(4, 6)}-${ymd.slice(6, 8)}`
      const weekend = WEEKEND.has(wd)
      if (off === '2' && (!weekend || note)) holidays.push({ date, name: note || '放假' })
      if (off === '0' && weekend) workdays.push({ date, name: note || '補班' })
    }
    if (count < 365) errors.push(`${src.year} 日曆只有 ${count} 天`)
    years.push(src.year)
  }
  years.sort()
  return {
    source: '行政院人事行政總處「中華民國政府行政機關辦公日曆表」',
    sourceUrl: 'https://data.gov.tw/dataset/14718',
    files: HOLIDAY_SOURCES,
    coverage: { from: `${years[0]}-01-01`, to: `${years.at(-1)}-12-31` },
    holidays,
    workdays,
  }
}
