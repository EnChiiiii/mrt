import { describe, expect, it } from 'vitest'
import { formatServiceMinutes, toServiceMinutes } from './time'

describe('toServiceMinutes', () => {
  it('一般時刻', () => {
    expect(toServiceMinutes('06:00')).toBe(360)
    expect(toServiceMinutes('23:59')).toBe(1439)
  })
  it('03:00 以前算前一個營運日', () => {
    expect(toServiceMinutes('00:00')).toBe(1440)
    expect(toServiceMinutes('00:30')).toBe(1470)
    expect(toServiceMinutes('02:59')).toBe(1619)
  })
  it('03:00 起算新的營運日', () => {
    expect(toServiceMinutes('03:00')).toBe(180)
  })
  it('24:00 視為 00:00', () => {
    expect(toServiceMinutes('24:00')).toBe(1440)
  })
  it('格式錯誤回傳 null', () => {
    expect(toServiceMinutes('6:00')).toBeNull()
    expect(toServiceMinutes('25:00')).toBeNull()
    expect(toServiceMinutes('12:60')).toBeNull()
    expect(toServiceMinutes('')).toBeNull()
  })
})

describe('formatServiceMinutes', () => {
  it('轉回 HH:MM', () => {
    expect(formatServiceMinutes(1470)).toBe('00:30')
    expect(formatServiceMinutes(360)).toBe('06:00')
  })
})
