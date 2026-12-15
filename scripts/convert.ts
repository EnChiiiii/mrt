/**
 * 把 data/raw/ 轉成網站使用的資料：
 * - public/data/network.json   路網、轉乘、站間行車時間
 * - public/data/timetable.json 時刻表、首末班、班距
 * - src/config/holidays.json   國定假日（官方辦公日曆）
 * 用法：node scripts/convert.ts
 * 資料有問題時列出全部錯誤並以非 0 結束，不寫出任何檔案。
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { buildHolidays } from './lib/holidays.ts'
import { buildNetwork, type EstimateNote } from './lib/network.ts'
import { ROOT } from './lib/raw.ts'
import { buildTimetable } from './lib/timetable.ts'

const errors: string[] = []
const notes: string[] = []
const estimates: EstimateNote[] = []

const network = buildNetwork(errors, estimates)
const timetable = errors.length ? null : buildTimetable(network, errors, notes)
const holidays = buildHolidays(errors)

if (errors.length || !timetable) {
  console.error(`資料檢查發現 ${errors.length} 個問題，沒有寫出任何檔案：`)
  for (const e of errors) console.error(`- ${e}`)
  process.exit(1)
}

mkdirSync(join(ROOT, 'public', 'data'), { recursive: true })
mkdirSync(join(ROOT, 'src', 'config'), { recursive: true })
writeFileSync(join(ROOT, 'public', 'data', 'network.json'), JSON.stringify(network))
writeFileSync(join(ROOT, 'public', 'data', 'timetable.json'), JSON.stringify(timetable))
writeFileSync(join(ROOT, 'src', 'config', 'holidays.json'), JSON.stringify(holidays, null, 2) + '\n')

const codes = Object.keys(timetable.stations).length
console.log(`network.json：${network.lines.length} 條路線、${network.stations.length} 個車站、${network.transfers.length} 筆轉乘`)
console.log(`timetable.json：${codes} 個車站代碼`)
console.log(`holidays.json：${holidays.coverage.from}～${holidays.coverage.to}，國定假日 ${holidays.holidays.length} 天、補班日 ${holidays.workdays.length} 天`)
for (const e of estimates) console.log(`推算：${e.route} ${e.from}–${e.to} = ${e.seconds} 秒（${e.detail}）`)
for (const n of notes) console.log(`注意：${n}`)
