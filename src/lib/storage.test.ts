import { afterEach, describe, expect, it, vi } from 'vitest'
import { readJson, writeJson } from './storage'

afterEach(() => vi.unstubAllGlobals())

describe('storage', () => {
  it('localStorage 會丟錯時不當掉，改存記憶體', () => {
    vi.stubGlobal('window', {
      get localStorage(): Storage {
        throw new Error('SecurityError')
      },
    })
    expect(writeJson('pins', ['BL12_R10'])).toBe(false)
    expect(readJson('pins', [])).toEqual(['BL12_R10'])
  })
  it('內容壞掉時回傳預設值', () => {
    vi.stubGlobal('window', {
      localStorage: { getItem: () => '{壞掉', setItem: () => {} },
    })
    expect(readJson('broken', ['x'])).toEqual(['x'])
  })
})
