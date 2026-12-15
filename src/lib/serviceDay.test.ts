import { describe, expect, it } from 'vitest'
import { getServiceDay, pickDayType } from './serviceDay'

// 時間都用 +08:00 寫，代表台北時間
const at = (iso: string) => new Date(iso)

describe('getServiceDay', () => {
  it('週五 23:50 屬於週五的營運日', () => {
    const d = getServiceDay(at('2026-12-18T23:50:00+08:00'))
    expect(d).toEqual({ date: '2026-12-18', weekday: 5, minutes: 23 * 60 + 50 })
  })
  it('週六 00:30 仍屬於週五的營運日，存成 1470', () => {
    const d = getServiceDay(at('2026-12-19T00:30:00+08:00'))
    expect(d).toEqual({ date: '2026-12-18', weekday: 5, minutes: 1470 })
  })
  it('週日 00:30 屬於週六的營運日', () => {
    const d = getServiceDay(at('2026-12-20T00:30:00+08:00'))
    expect(d.date).toBe('2026-12-19')
    expect(d.weekday).toBe(6)
  })
  it('03:00 換日', () => {
    expect(getServiceDay(at('2026-12-19T02:59:00+08:00')).date).toBe('2026-12-18')
    expect(getServiceDay(at('2026-12-19T03:00:00+08:00')).date).toBe('2026-12-19')
  })
  it('跨月、跨年', () => {
    expect(getServiceDay(at('2027-01-01T01:00:00+08:00')).date).toBe('2026-12-31')
  })
  it('同一個時間點，不論裝置時區都得到台北的營運日', () => {
    // 這個時間點在 UTC 是 12/18 16:30，在台北是 12/19 00:30
    const d = getServiceDay(new Date(Date.UTC(2026, 11, 18, 16, 30)))
    expect(d).toEqual({ date: '2026-12-18', weekday: 5, minutes: 1470 })
  })
})

describe('pickDayType', () => {
  const two = ['weekday', 'holiday'] as const
  const three = ['weekday', 'saturday', 'sunday'] as const
  it('平日／假日', () => {
    expect(pickDayType({ date: '2026-12-18', weekday: 5 }, [...two])).toBe('weekday')
    expect(pickDayType({ date: '2026-12-19', weekday: 6 }, [...two])).toBe('holiday')
    expect(pickDayType({ date: '2026-12-20', weekday: 0 }, [...two])).toBe('holiday')
  })
  it('平日／週六／週日', () => {
    expect(pickDayType({ date: '2026-12-18', weekday: 5 }, [...three])).toBe('weekday')
    expect(pickDayType({ date: '2026-12-19', weekday: 6 }, [...three])).toBe('saturday')
    expect(pickDayType({ date: '2026-12-20', weekday: 0 }, [...three])).toBe('sunday')
  })
  it('國定假日', () => {
    const holidays = new Set(['2026-12-25']) // 測試用的假設日期，不代表真實假日
    expect(pickDayType({ date: '2026-12-25', weekday: 5 }, [...two], holidays)).toBe('holiday')
    expect(pickDayType({ date: '2026-12-25', weekday: 5 }, [...three], holidays)).toBe('sunday')
  })
})
