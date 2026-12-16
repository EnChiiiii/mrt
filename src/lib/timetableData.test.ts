import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { decodeTimes } from './schedule'
import { formatServiceMinutes } from './time'
import type { TimetableFile } from '../types/timetable'

const tt: TimetableFile = JSON.parse(readFileSync(new URL('../../public/data/timetable.json', import.meta.url), 'utf8'))
const lastOf = (code: string, dest: string, day: 'weekday' | 'holiday') =>
  formatServiceMinutes(decodeTimes(tt.stations[code].dirs.find((d) => d.dest === dest)!.days[day]!).at(-1)!)

describe('網站時刻表資料', () => {
  // 使用者決定（2026-12-16）：環狀線假日往大坪林，以首末班資料的末班為上限（官網 PDF：頭前庄 00:04）
  it('頭前庄往大坪林的假日末班是 00:04（和官網一致）', () => {
    expect(lastOf('Y18', 'Y07', 'holiday')).toBe('00:04')
    expect(lastOf('Y18', 'Y07', 'weekday')).toBe('00:04')
  })
  it('台北車站板南線末班 00:49（官網核對）', () => {
    expect(lastOf('BL12', 'BL01', 'weekday')).toBe('00:49')
    expect(lastOf('BL12', 'BL23', 'holiday')).toBe('00:49')
  })
})
