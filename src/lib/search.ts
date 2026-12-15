/** 車站搜尋：中文站名、英文站名或站號。純函式。 */

export interface SearchableStation {
  id: string
  nameZh: string
  nameEn: string
  codes: { code: string }[]
}

/** 全形轉半形、轉小寫、去掉空白和連字號；「臺」視同「台」。 */
export function normalize(s: string): string {
  return s
    .replace(/[！-～]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/　/g, ' ')
    .toLowerCase()
    .replace(/[\s\-‐–—'’.]/g, '')
    .replace(/臺/g, '台')
}

/** 回傳符合的車站，依相符程度排序（站號完全相符 > 開頭相符 > 包含）。 */
export function searchStations<T extends SearchableStation>(stations: T[], query: string, limit = 12): T[] {
  const q = normalize(query)
  if (!q) return []
  const scored: { s: T; score: number }[] = []
  for (const s of stations) {
    const zh = normalize(s.nameZh)
    const en = normalize(s.nameEn)
    const codes = s.codes.map((c) => normalize(c.code))
    let score = 0
    if (codes.includes(q)) score = 100
    else if (zh === q || en === q) score = 90
    else if (zh.startsWith(q)) score = 80
    else if (en.startsWith(q)) score = 70
    else if (codes.some((c) => c.startsWith(q))) score = 60
    else if (zh.includes(q)) score = 50
    else if (en.includes(q)) score = 40
    if (score) scored.push({ s, score })
  }
  return scored
    .sort((a, b) => b.score - a.score || a.s.nameZh.length - b.s.nameZh.length)
    .slice(0, limit)
    .map((x) => x.s)
}
