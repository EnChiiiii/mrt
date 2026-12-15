import { describe, expect, it } from 'vitest'
import { buildLineSchedule, decodeTimes, groupByHour, lastTrainCountdown, nextDepartures } from './schedule'
import { getServiceDay } from './serviceDay'
import { toServiceMinutes } from './time'
import type { StationTimetable } from '../types/timetable'

const m = (hhmm: string) => toServiceMinutes(hhmm)!

describe('decodeTimes', () => {
  it('差分編碼還原', () => {
    expect(decodeTimes([360, 7, 8])).toEqual([360, 367, 375])
    expect(decodeTimes([])).toEqual([])
  })
})

describe('nextDepartures（下一班車）', () => {
  const times = ['23:40', '23:52', '00:05', '00:20'].map(m)
  it('含同一分鐘發車的那班', () => {
    expect(nextDepartures(times, m('23:52'))).toEqual([m('23:52'), m('00:05'), m('00:20')])
  })
  it('跨午夜：23:59 的下一班是 00:05', () => {
    expect(nextDepartures(times, m('23:59'), 1)).toEqual([m('00:05')])
  })
  it('末班開出後沒有下一班', () => {
    expect(nextDepartures(times, m('00:21'))).toEqual([])
  })
})

describe('lastTrainCountdown（末班車倒數）', () => {
  const last = m('00:20')
  it('末班車開出前 1 分鐘', () => {
    expect(lastTrainCountdown(last, m('00:19'))).toBe(1)
  })
  it('末班車發車的那一分鐘', () => {
    expect(lastTrainCountdown(last, m('00:20'))).toBe(0)
  })
  it('末班車開出後', () => {
    expect(lastTrainCountdown(last, m('00:21'))).toBe('departed')
    expect(lastTrainCountdown(last, m('02:59'))).toBe('departed')
  })
  it('60 分鐘內才倒數', () => {
    expect(lastTrainCountdown(last, m('23:20'))).toBe(60)
    expect(lastTrainCountdown(last, m('23:19'))).toBeNull()
  })
  it('凌晨 03:00 換日後，不再顯示已開出', () => {
    // 03:00 是新營運日的 180 分，遠早於末班
    expect(lastTrainCountdown(last, m('03:00'))).toBeNull()
  })
  it('裝置時區不在台灣：用台北時間計算', () => {
    // 台北 00:19 = UTC 前一天 16:19；不論裝置在哪個時區，Date 代表的是同一個時間點
    const now = getServiceDay(new Date(Date.UTC(2026, 11, 18, 16, 19)))
    expect(now.minutes).toBe(m('00:19'))
    expect(lastTrainCountdown(last, now.minutes)).toBe(1)
  })
})

describe('groupByHour', () => {
  it('跨午夜依小時排列，標出首末班', () => {
    const rows = groupByHour(['23:50', '23:58', '00:10'].map(m))
    expect(rows).toEqual([
      { hour: '23', items: [{ text: '50', mark: 'first' }, { text: '58', mark: undefined }] },
      { hour: '00', items: [{ text: '10', mark: 'last' }] },
    ])
  })
})

describe('buildLineSchedule', () => {
  const tt: StationTimetable = {
    lineId: 'R',
    dayTypes: ['weekday', 'saturday', 'sunday'],
    kind: 'timetable',
    dataDate: '2026-10-03',
    dirs: [
      { dest: 'R28', direction: 0, shortTurn: false, days: { weekday: [m('06:00'), 10, 10], saturday: [m('06:30')] } },
      { dest: 'R22', direction: 0, shortTurn: true, days: { weekday: [m('07:00')] } },
    ],
  }
  const nameOf = (c: string) => ({ R28: '淡水', R22: '北投' })[c] ?? c
  it('今天的班表：有下一班與倒數', () => {
    const s = buildLineSchedule('R10', tt, { day: 'weekday', isToday: true, now: m('06:05'), nameOf })
    expect(s.status).toBe('timetable')
    expect(s.directions[0]).toMatchObject({ headsign: '往淡水', first: '06:00', last: '06:20', next: ['06:10', '06:20'], lastCountdown: 15 })
  })
  it('不是今天的班表：不顯示下一班與倒數', () => {
    const s = buildLineSchedule('R10', tt, { day: 'weekday', isToday: false, now: m('06:05'), nameOf })
    expect(s.directions[0].next).toBeNull()
    expect(s.directions[0].lastCountdown).toBeNull()
  })
  it('某個終點在這種班表沒有班次就不列出（例：區間車只有平日）', () => {
    const s = buildLineSchedule('R10', tt, { day: 'saturday', isToday: false, now: 0, nameOf })
    expect(s.directions.map((d) => d.destCode)).toEqual(['R28'])
  })
  it('沒有資料時狀態為 none', () => {
    expect(buildLineSchedule('R10', undefined, { day: 'weekday', isToday: true, now: 0, nameOf }).status).toBe('none')
    expect(buildLineSchedule('R10', tt, { day: 'holiday', isToday: true, now: 0, nameOf }).status).toBe('none')
  })
})
