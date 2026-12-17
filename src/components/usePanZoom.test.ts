import { describe, expect, it } from 'vitest'
import { animationProgress, isValidView } from './usePanZoom'

describe('animationProgress（路線圖動畫進度）', () => {
  it('長度 0 的動畫直接完成，即使第一格時間和開始時間相同（iPhone 計時只到 1 毫秒）', () => {
    expect(animationProgress(1000, 1000, 0)).toBe(1)
    expect(animationProgress(1001, 1000, 0)).toBe(1)
    expect(animationProgress(999, 1000, 0)).toBe(1)
  })

  it('第一格時間早於開始時間時，進度不會小於 0', () => {
    expect(animationProgress(990, 1000, 280)).toBe(0)
  })

  it('一般情況照比例計算，最多到 1', () => {
    expect(animationProgress(1140, 1000, 280)).toBeCloseTo(0.5)
    expect(animationProgress(2000, 1000, 280)).toBe(1)
  })

  it('任何輸入都回傳正常數字', () => {
    for (const [t, t0, d] of [
      [NaN, 0, 280],
      [0, NaN, 280],
      [5, 5, NaN],
      [Infinity, 0, 280],
    ]) {
      expect(Number.isFinite(animationProgress(t, t0, d))).toBe(true)
    }
  })
})

describe('isValidView（地圖位置是否有效）', () => {
  it('正常位置有效', () => {
    expect(isValidView({ x: 187.5, y: 310.8, scale: 1.2 })).toBe(true)
  })

  it('含有不是數字或無限大的位置無效', () => {
    expect(isValidView({ x: NaN, y: 0, scale: 1.2 })).toBe(false)
    expect(isValidView({ x: 0, y: Infinity, scale: 1.2 })).toBe(false)
    expect(isValidView({ x: 0, y: 0, scale: NaN })).toBe(false)
    expect(isValidView({ x: 0, y: 0, scale: 0 })).toBe(false)
  })
})
