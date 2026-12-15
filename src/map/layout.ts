/**
 * 自己設計的簡化路線圖座標（格點）。不描摹官方路線圖。
 *
 * - 以台北車站為原點 (0,0)，x 向右（東）、y 向下（南）。
 * - 一格橫向 UNIT_X px、直向 UNIT_Y px。橫向較寬，讓水平路段的中文站名不會互相重疊。
 * - label：站名放在車站的哪一側。r 右、l 左、t 上、b 下、tr 右上、tl 左上、br 右下、bl 左下。
 * - key 是 network.json 的車站 id（合併後的車站代碼）。
 */

export const UNIT_X = 60
export const UNIT_Y = 40

export type LabelSide = 'r' | 'l' | 't' | 'b' | 'tr' | 'tl' | 'br' | 'bl'

export interface StationLayout {
  x: number
  y: number
  label: LabelSide
}

export const STATION_LAYOUT: Record<string, StationLayout> = {
  // 板南線（BL）
  BL01: { x: -12, y: 8, label: 'b' },
  BL02: { x: -11, y: 7, label: 'l' },
  BL03: { x: -10, y: 6, label: 'l' },
  BL04: { x: -9, y: 5, label: 'l' },
  BL05: { x: -8, y: 4, label: 'l' },
  BL06: { x: -7, y: 3, label: 'l' },
  BL07_Y16: { x: -6, y: 2, label: 'l' },
  BL08: { x: -5, y: 1, label: 'br' },
  BL09: { x: -4, y: 0, label: 't' },
  BL10: { x: -3, y: 0, label: 'b' },
  BL11_G12: { x: -2, y: 0, label: 'bl' },
  BL12_R10: { x: 0, y: 0, label: 'tr' },
  BL13: { x: 1, y: 0, label: 'b' },
  BL14_O07: { x: 2, y: 0, label: 'tr' },
  BL15_BR10: { x: 3, y: 0, label: 'tr' },
  BL16: { x: 4, y: 0, label: 'b' },
  BL17: { x: 5, y: 0, label: 'b' },
  BL18: { x: 6, y: 0, label: 'b' },
  BL19: { x: 7, y: 0, label: 'b' },
  BL20: { x: 8, y: 0, label: 'b' },
  BL21: { x: 9, y: 0, label: 'b' },
  BL22: { x: 10, y: 0, label: 'b' },
  BL23_BR24: { x: 11, y: -1, label: 'r' },

  // 文湖線（BR）
  BR01: { x: 9, y: 5, label: 'b' },
  BR02: { x: 8, y: 5, label: 'b' },
  BR03: { x: 7, y: 5, label: 'b' },
  BR04: { x: 6, y: 5, label: 'b' },
  BR05: { x: 5, y: 5, label: 'b' },
  BR06: { x: 4, y: 5, label: 'bl' },
  BR07: { x: 3, y: 4, label: 'l' },
  BR08: { x: 3, y: 3, label: 'l' },
  BR09_R05: { x: 3, y: 2, label: 'tr' },
  BR12: { x: 3, y: -2, label: 'r' },
  BR13: { x: 3, y: -3, label: 'r' },
  BR14: { x: 3, y: -4, label: 'l' },
  BR15: { x: 4, y: -5, label: 't' },
  BR16: { x: 5, y: -5, label: 't' },
  BR17: { x: 6, y: -5, label: 't' },
  BR18: { x: 7, y: -5, label: 't' },
  BR19: { x: 8, y: -5, label: 't' },
  BR20: { x: 9, y: -5, label: 't' },
  BR21: { x: 10, y: -5, label: 't' },
  BR22: { x: 11, y: -4, label: 'r' },
  BR23: { x: 11, y: -3, label: 'r' },

  // 松山新店線（G）
  G01: { x: 0, y: 11, label: 'b' },
  G02: { x: 0, y: 10, label: 'r' },
  G03: { x: 0, y: 9, label: 'r' },
  G03A: { x: -1, y: 10, label: 'l' },
  G04_Y07: { x: 0, y: 8, label: 'r' },
  G05: { x: 0, y: 7, label: 'r' },
  G06: { x: 0, y: 6, label: 'r' },
  G07: { x: 0, y: 5, label: 'r' },
  G08: { x: 0, y: 4, label: 'r' },
  G09_O05: { x: 0, y: 3, label: 'l' },
  G10_R08: { x: 0, y: 2, label: 'bl' },
  G11: { x: -1, y: 1, label: 'bl' },
  G13: { x: -1, y: -1, label: 't' },
  G14_R11: { x: 0, y: -1, label: 'tr' },
  G15_O08: { x: 2, y: -1, label: 'tl' },
  BR11_G16: { x: 3, y: -1, label: 'tl' },
  G17: { x: 4, y: -1, label: 't' },
  G18: { x: 5, y: -1, label: 't' },
  G19: { x: 6, y: -1, label: 't' },

  // 中和新蘆線（O）
  O01: { x: -4, y: 7, label: 'b' },
  O02_Y11: { x: -3, y: 6, label: 'r' },
  O03: { x: -2, y: 5, label: 'r' },
  O04: { x: -1, y: 4, label: 'r' },
  O06_R07: { x: 1, y: 2, label: 'b' },
  O09: { x: 2, y: -2, label: 'l' },
  O10: { x: 1, y: -3, label: 'tr' },
  O11_R13: { x: 0, y: -3, label: 'tl' },
  O12: { x: -1, y: -3, label: 'b' },
  O13: { x: -2, y: -3, label: 'b' },
  O14: { x: -3, y: -3, label: 'b' },
  O15: { x: -4, y: -3, label: 'b' },
  O16: { x: -5, y: -3, label: 'b' },
  O17_Y18: { x: -6, y: -3, label: 'bl' },
  O18: { x: -7, y: -3, label: 'b' },
  O19: { x: -8, y: -3, label: 'b' },
  O20: { x: -9, y: -3, label: 'b' },
  O21: { x: -10, y: -3, label: 'b' },
  O50: { x: -2, y: -4, label: 'r' },
  O51: { x: -3, y: -5, label: 'r' },
  O52: { x: -4, y: -6, label: 'r' },
  O53: { x: -5, y: -7, label: 'r' },
  O54: { x: -6, y: -8, label: 'r' },

  // 淡水信義線（R）
  R01: { x: 7, y: 2, label: 'b' },
  R02: { x: 6, y: 2, label: 'b' },
  R03: { x: 5, y: 2, label: 'b' },
  R04: { x: 4, y: 2, label: 'b' },
  R06: { x: 2, y: 2, label: 'b' },
  R09: { x: 0, y: 1, label: 'r' },
  R12: { x: 0, y: -2, label: 'r' },
  R14: { x: 0, y: -4, label: 'r' },
  R15: { x: 0, y: -5, label: 'r' },
  R16: { x: 0, y: -6, label: 'r' },
  R17: { x: 0, y: -7, label: 'r' },
  R18: { x: 0, y: -8, label: 'r' },
  R19: { x: 0, y: -9, label: 'r' },
  R20: { x: -1, y: -10, label: 'r' },
  R21: { x: -2, y: -11, label: 'r' },
  R22: { x: -3, y: -12, label: 'r' },
  R22A: { x: -2, y: -13, label: 'r' },
  R23: { x: -4, y: -13, label: 'l' },
  R24: { x: -5, y: -14, label: 'l' },
  R25: { x: -6, y: -15, label: 'l' },
  R26: { x: -7, y: -16, label: 'l' },
  R27: { x: -8, y: -17, label: 'l' },
  R28: { x: -9, y: -18, label: 'l' },

  // 環狀線（Y）
  Y08: { x: -1, y: 8, label: 'b' },
  Y09: { x: -2, y: 8, label: 'b' },
  Y10: { x: -3, y: 8, label: 'b' },
  Y12: { x: -4, y: 6, label: 'tl' },
  Y13: { x: -5, y: 6, label: 'b' },
  Y14: { x: -6, y: 5, label: 'l' },
  Y15: { x: -6, y: 4, label: 'r' },
  Y17: { x: -6, y: 1, label: 'l' },
  Y19: { x: -6, y: -4, label: 'l' },
  Y20: { x: -6, y: -5, label: 'l' },
}

/** 兩站之間需要轉折時的中間點（格點），key 為「站代碼>站代碼」（去程方向）。 */
export const SEGMENT_BENDS: Record<string, [number, number][]> = {
  'O06>O07': [[2, 1]],
}

/** 路線名稱標籤放在哪一站旁（端點），讓不靠顏色也能辨識路線。 */
export const LINE_TAGS: { lineId: string; stationId: string; dx: number; dy: number }[] = [
  { lineId: 'BL', stationId: 'BL01', dx: -1, dy: 0.2 },
  { lineId: 'BR', stationId: 'BR01', dx: 1, dy: 0 },
  { lineId: 'G', stationId: 'G01', dx: 0, dy: 1.3 },
  { lineId: 'O', stationId: 'O21', dx: -1, dy: 0 },
  { lineId: 'R', stationId: 'R28', dx: -0.4, dy: -1 },
  { lineId: 'Y', stationId: 'Y20', dx: 0, dy: -1 },
]
