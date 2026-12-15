/**
 * localStorage 的安全包裝：無痕模式、停用儲存或容量已滿時不讓網頁當掉，
 * 改用記憶體暫存（重新整理後消失）。
 */
const memory = new Map<string, string>()

export function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key) ?? memory.get(key)
    return raw == null ? fallback : (JSON.parse(raw) as T)
  } catch {
    const raw = memory.get(key)
    try {
      return raw == null ? fallback : (JSON.parse(raw) as T)
    } catch {
      return fallback
    }
  }
}

/** 回傳 true 表示有存進 localStorage；false 表示只存在記憶體。 */
export function writeJson(key: string, value: unknown): boolean {
  const raw = JSON.stringify(value)
  memory.set(key, raw)
  try {
    window.localStorage.setItem(key, raw)
    return true
  } catch {
    return false
  }
}
