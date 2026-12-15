import { describe, expect, it } from 'vitest'
import { normalize, searchStations } from './search'

const stations = [
  { id: 'BL12_R10', nameZh: '台北車站', nameEn: 'Taipei Main Station', codes: [{ code: 'BL12' }, { code: 'R10' }] },
  { id: 'BL08', nameZh: '新埔', nameEn: 'Xinpu', codes: [{ code: 'BL08' }] },
  { id: 'Y17', nameZh: '新埔民生', nameEn: 'Xinpu Minsheng', codes: [{ code: 'Y17' }] },
  { id: 'R03', nameZh: '台北101/世貿', nameEn: 'Taipei 101/World Trade Center', codes: [{ code: 'R03' }] },
]
const ids = (q: string) => searchStations(stations, q).map((s) => s.id)

describe('normalize', () => {
  it('全形、大小寫、空白、臺', () => {
    expect(normalize('ＢＬ１２')).toBe('bl12')
    expect(normalize(' Taipei Main ')).toBe('taipeimain')
    expect(normalize('臺北車站')).toBe('台北車站')
  })
})

describe('searchStations', () => {
  it('中文站名', () => {
    expect(ids('新埔')).toEqual(['BL08', 'Y17'])
    expect(ids('臺北車站')).toEqual(['BL12_R10'])
  })
  it('英文站名，不分大小寫和空白', () => {
    expect(ids('xinpu minsheng')).toEqual(['Y17'])
    expect(ids('taipei')).toContain('BL12_R10')
  })
  it('站號', () => {
    expect(ids('r10')).toEqual(['BL12_R10'])
    expect(ids('Y1')).toEqual(['Y17'])
  })
  it('無結果、空字串', () => {
    expect(ids('不存在')).toEqual([])
    expect(ids('  ')).toEqual([])
  })
})
