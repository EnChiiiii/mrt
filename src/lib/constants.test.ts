import { describe, expect, it } from 'vitest'
import { SERVICE_DAY_CUTOFF_HOUR, TIMEZONE } from './constants'

describe('基本常數', () => {
  it('時區為台北、營運日 03:00 換日', () => {
    expect(TIMEZONE).toBe('Asia/Taipei')
    expect(SERVICE_DAY_CUTOFF_HOUR).toBe(3)
  })
})
