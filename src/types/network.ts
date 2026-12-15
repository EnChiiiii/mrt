/** public/data/network.json 的格式：路網（不含時刻）。 */

export interface NetworkLine {
  /** 路線代碼，例如 BL、Y */
  id: string
  /** TDX 系統代碼：TRTC 或 NTMC */
  system: string
  nameZh: string
  nameEn: string
  /** TDX 提供的路線色 */
  color: string
}

export interface NetworkRoute {
  /** 行駛路線代碼，例如 O-1、R-3 */
  id: string
  lineId: string
  /** 去程方向的站序（車站代碼） */
  stationCodes: string[]
  /** full：全程；shortTurn：區間車（是另一條行駛路線的一段）；branch：支線 */
  kind: 'full' | 'shortTurn' | 'branch'
  /** 相鄰兩站的行駛時間（秒），長度 = 站數 − 1。區間車沒有（用全程的） */
  runSeconds?: number[]
  /** 各站停靠時間（秒），長度 = 站數。只在列車通過中途站時計入 */
  dwellSeconds?: number[]
}

export interface NetworkStation {
  /** 車站 id：合併後的車站代碼，以 _ 相連，例如 BL12_R10 */
  id: string
  nameZh: string
  nameEn: string
  /** 這站在各路線的車站代碼 */
  codes: { code: string; lineId: string }[]
}

export interface NetworkTransfer {
  from: string
  to: string
  fromLine: string
  toLine: string
  /** 轉乘耗時參考時間（分），TDX LineTransfer.TransferTime */
  minutes: number
  /** true：站內轉乘；false：需出站 */
  onSite: boolean
  /** true：同一站、同一路線的分岔或支線換車（例：大橋頭、北投、七張） */
  branch: boolean
}

/** 某站某路線代碼可搭乘的一個終點方向（取自時刻表；文湖線取自首末班車資料）。 */
export interface NetworkDestination {
  /** 終點站代碼 */
  dest: string
  /** 0：沿去程站序往後；1：往前 */
  direction: 0 | 1
  /** 區間車（終點不是全程或支線的端點） */
  shortTurn: boolean
}

export interface Network {
  generatedAt: string
  sourceDates: Record<string, string>
  lines: NetworkLine[]
  routes: NetworkRoute[]
  stations: NetworkStation[]
  transfers: NetworkTransfer[]
  /** key：車站代碼 */
  destinations: Record<string, NetworkDestination[]>
}
