import { describe, expect, it } from 'vitest'
import { HOLIDAY_CALENDAR, holidayCovered } from './holidays'
import { pickDayType } from './serviceDay'

describe('國定假日設定（官方辦公日曆）', () => {
  it('2026-10-09（週五，補假）用假日班表', () => {
    expect(HOLIDAY_CALENDAR.holidays.has('2026-10-09')).toBe(true)
    expect(pickDayType({ date: '2026-10-09', weekday: 5 }, ['weekday', 'holiday'], HOLIDAY_CALENDAR)).toBe('holiday')
  })
  it('一般平日不是假日', () => {
    expect(pickDayType({ date: '2026-12-16', weekday: 3 }, ['weekday', 'holiday'], HOLIDAY_CALENDAR)).toBe('weekday')
  })
  it('涵蓋範圍', () => {
    expect(holidayCovered('2026-12-16')).toBe(true)
    expect(holidayCovered('2028-01-01')).toBe(false)
  })
})
