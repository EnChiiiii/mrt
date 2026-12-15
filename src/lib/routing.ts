/**
 * 到各站分鐘數：Dijkstra 最短路徑（純函式，不依賴 React）。
 *
 * 【節點】「車站代碼＋行駛路線＋狀態」。同一個轉乘站在每條行駛路線上各有節點；
 *   分岔（O-1 迴龍／O-2 蘆洲）、支線（G-3 小碧潭、R-3 新北投）是不同的行駛路線。
 *   每個（車站, 路線）有兩個狀態：
 *   - ARRIVE：列車剛停進這站（可以在這裡下車）
 *   - DEPART：列車要從這站開出（上車後的狀態）
 *   這樣「中途站停靠時間」只在列車經過中途站時計入，起點、終點不會多算。
 *
 * 【邊】見 buildGraph：
 *   - 行駛：DEPART(A) → ARRIVE(B)，相鄰兩站的行駛時間（反方向沿用同一個數字）
 *   - 停靠：ARRIVE(B) → DEPART(B)，B 站的停靠時間
 *   - 轉乘：ARRIVE(X, 路線1) → DEPART(Y, 路線2)，站內轉乘時間，轉乘次數 +1
 *
 * 【兩種比較方式】見 compareFastest／compareFewest：
 *   成本是（秒數, 轉乘次數）兩個數，Dijkstra 用不同的先後順序比較就得到兩種結果。
 *   兩個數都只會增加，所以照字典順序比較仍然適用 Dijkstra。
 *
 * 內部用秒，最後才無條件進位成分鐘（docs/decisions.md）。
 */
import type { Network, NetworkRoute, NetworkTransfer } from '../types/network.ts'
import type { TravelLeg, TravelPlan, TravelResult } from '../types/schedule.ts'

const ARRIVE = 0
const DEPART = 1

interface GraphNode {
  code: string
  routeId: string
  lineId: string
  state: typeof ARRIVE | typeof DEPART
}

type EdgeInfo = { kind: 'run' } | { kind: 'dwell' } | { kind: 'transfer'; transfer: NetworkTransfer }

interface Edge {
  to: number
  seconds: number
  info: EdgeInfo
}

export interface Graph {
  network: Network
  nodes: GraphNode[]
  edges: Edge[][]
  /** 車站 id → 它所有的節點 */
  stationNodes: Map<string, number[]>
  routes: Map<string, NetworkRoute>
  nameOf: (code: string) => string
}

export interface GraphOptions {
  /** 測試用：略過某些轉乘 */
  skipTransfer?: (t: NetworkTransfer) => boolean
}

export function buildGraph(network: Network, options: GraphOptions = {}): Graph {
  const nodes: GraphNode[] = []
  const edges: Edge[][] = []
  const index = new Map<string, number>()
  const key = (code: string, routeId: string, state: number) => `${code}|${routeId}|${state}`
  const nodeOf = (code: string, route: NetworkRoute, state: typeof ARRIVE | typeof DEPART) => {
    const k = key(code, route.id, state)
    let i = index.get(k)
    if (i === undefined) {
      i = nodes.length
      nodes.push({ code, routeId: route.id, lineId: route.lineId, state })
      edges.push([])
      index.set(k, i)
    }
    return i
  }
  const addEdge = (from: number, to: number, seconds: number, info: EdgeInfo) => edges[from].push({ to, seconds, info })

  // 區間車是全程車的一段，不另外建節點
  const routes = network.routes.filter((r) => r.kind !== 'shortTurn')
  const routesByCode = new Map<string, NetworkRoute[]>()
  for (const r of routes) {
    if (!r.runSeconds || !r.dwellSeconds) throw new Error(`${r.id} 缺少站間時間`)
    const codes = r.stationCodes
    codes.forEach((code, i) => {
      const arrive = nodeOf(code, r, ARRIVE)
      const depart = nodeOf(code, r, DEPART)
      addEdge(arrive, depart, r.dwellSeconds![i], { kind: 'dwell' })
      if (!routesByCode.has(code)) routesByCode.set(code, [])
      routesByCode.get(code)!.push(r)
    })
    for (let i = 0; i + 1 < codes.length; i++) {
      const run = r.runSeconds[i]
      addEdge(nodeOf(codes[i], r, DEPART), nodeOf(codes[i + 1], r, ARRIVE), run, { kind: 'run' })
      addEdge(nodeOf(codes[i + 1], r, DEPART), nodeOf(codes[i], r, ARRIVE), run, { kind: 'run' })
    }
  }

  // 轉乘：只用 LineTransfer 有的組合（不靠站名相同判斷）
  for (const t of network.transfers) {
    if (options.skipTransfer?.(t)) continue
    for (const r1 of routesByCode.get(t.from) ?? []) {
      for (const r2 of routesByCode.get(t.to) ?? []) {
        // 分岔站（大橋頭、七張、北投）：只能換到「另一條」行駛路線
        if (t.from === t.to && r1.id === r2.id) continue
        addEdge(nodeOf(t.from, r1, ARRIVE), nodeOf(t.to, r2, DEPART), t.minutes * 60, { kind: 'transfer', transfer: t })
      }
    }
  }

  const stationNodes = new Map<string, number[]>()
  const codeName = new Map<string, string>()
  for (const s of network.stations) {
    const list: number[] = []
    for (const c of s.codes) {
      codeName.set(c.code, s.nameZh)
      for (const r of routesByCode.get(c.code) ?? []) list.push(index.get(key(c.code, r.id, ARRIVE))!, index.get(key(c.code, r.id, DEPART))!)
    }
    stationNodes.set(s.id, list)
  }
  return {
    network,
    nodes,
    edges,
    stationNodes,
    routes: new Map(routes.map((r) => [r.id, r])),
    nameOf: (code) => codeName.get(code) ?? code,
  }
}

/** 成本：秒數與轉乘次數 */
interface Cost {
  seconds: number
  transfers: number
}
type Compare = (a: Cost, b: Cost) => number
/** 最快：先比時間，同時間再比轉乘次數 */
const compareFastest: Compare = (a, b) => a.seconds - b.seconds || a.transfers - b.transfers
/** 最少轉乘：先比轉乘次數，再比時間 */
const compareFewest: Compare = (a, b) => a.transfers - b.transfers || a.seconds - b.seconds

interface Search {
  cost: (Cost | null)[]
  prev: ({ from: number; edge: Edge } | null)[]
}

function dijkstra(graph: Graph, sources: number[], compare: Compare): Search {
  const n = graph.nodes.length
  const cost: (Cost | null)[] = new Array(n).fill(null)
  const prev: Search['prev'] = new Array(n).fill(null)
  const done = new Uint8Array(n)
  for (const s of sources) cost[s] = { seconds: 0, transfers: 0 }
  // 節點只有幾百個，每次直接找最小的未處理節點即可
  for (;;) {
    let u = -1
    for (let i = 0; i < n; i++) {
      if (!done[i] && cost[i] && (u === -1 || compare(cost[i]!, cost[u]!) < 0)) u = i
    }
    if (u === -1) break
    done[u] = 1
    const cu = cost[u]!
    for (const e of graph.edges[u]) {
      const next: Cost = { seconds: cu.seconds + e.seconds, transfers: cu.transfers + (e.info.kind === 'transfer' ? 1 : 0) }
      const cv = cost[e.to]
      if (!cv || compare(next, cv) < 0) {
        cost[e.to] = next
        prev[e.to] = { from: u, edge: e }
      }
    }
  }
  return { cost, prev }
}

/** 取一站所有節點中最好的那個；同成本時優先選「到站」狀態 */
function bestNode(graph: Graph, search: Search, stationId: string, compare: Compare): number | null {
  let best: number | null = null
  for (const i of graph.stationNodes.get(stationId) ?? []) {
    const c = search.cost[i]
    if (!c) continue
    if (best === null) best = i
    else {
      const d = compare(c, search.cost[best]!)
      if (d < 0 || (d === 0 && graph.nodes[i].state === ARRIVE && graph.nodes[best].state !== ARRIVE)) best = i
    }
  }
  return best
}

/** 搭車方向：這一段兩站之間的所有行駛路線，往前方終點站的站名 */
function headsign(graph: Graph, lineId: string, from: string, to: string): string {
  const names: string[] = []
  for (const r of graph.routes.values()) {
    if (r.lineId !== lineId) continue
    const i = r.stationCodes.indexOf(from)
    const j = r.stationCodes.indexOf(to)
    if (i < 0 || j < 0) continue
    const end = j > i ? r.stationCodes.at(-1)! : r.stationCodes[0]
    const name = graph.nameOf(end)
    if (!names.includes(name)) names.push(name)
  }
  return names.join('／')
}

function buildPlan(graph: Graph, search: Search, target: number): TravelPlan {
  const path: Edge[] = []
  const starts: number[] = []
  for (let v = target; search.prev[v]; v = search.prev[v]!.from) {
    path.unshift(search.prev[v]!.edge)
    starts.unshift(search.prev[v]!.from)
  }
  const legs: TravelLeg[] = []
  path.forEach((e, i) => {
    const from = graph.nodes[starts[i]]
    const to = graph.nodes[e.to]
    if (e.info.kind === 'transfer') {
      const t = e.info.transfer
      legs.push({ kind: 'transfer', from: t.from, to: t.to, minutes: t.minutes, onSite: t.onSite })
    } else if (e.info.kind === 'run') {
      const last = legs.at(-1)
      if (last?.kind === 'ride' && last.routeId === from.routeId && last.to === from.code) {
        last.to = to.code
        last.stops++
      } else {
        legs.push({ kind: 'ride', lineId: from.lineId, routeId: from.routeId, from: from.code, to: to.code, stops: 1, headsign: '' })
      }
    }
  })
  const lineName = new Map(graph.network.lines.map((l) => [l.id, l.nameZh]))
  const steps: string[] = []
  for (const l of legs) {
    if (l.kind === 'ride') {
      l.headsign = headsign(graph, l.lineId, l.from, l.to)
      steps.push(`搭${lineName.get(l.lineId)} 往${l.headsign}，坐 ${l.stops} 站到${graph.nameOf(l.to)}`)
    } else {
      const a = graph.nameOf(l.from)
      const b = graph.nameOf(l.to)
      if (l.onSite) steps.push(`在${a}站內轉乘（步行約 ${l.minutes} 分）`)
      else if (a === b) steps.push(`在${a}出站，步行轉乘（約 ${l.minutes} 分，需出站）`)
      else steps.push(`在${a}出站，步行到${b}轉乘（約 ${l.minutes} 分，需出站）`)
    }
  }
  const c = search.cost[target]!
  return { minutes: Math.ceil(c.seconds / 60), seconds: c.seconds, transfers: c.transfers, steps, legs }
}

/** 從一站出發到每一站（含自己，0 分）的最快與最少轉乘走法 */
export function travelFrom(graph: Graph, originId: string): TravelResult[] {
  const sources = graph.stationNodes.get(originId) ?? []
  const fast = dijkstra(graph, sources, compareFastest)
  const few = dijkstra(graph, sources, compareFewest)
  return graph.network.stations.map((s) => {
    const fn = bestNode(graph, fast, s.id, compareFastest)
    if (fn === null) return { stationId: s.id, minutes: null, fastest: null, fewestTransfers: null }
    const fastest = buildPlan(graph, fast, fn)
    const wn = bestNode(graph, few, s.id, compareFewest)!
    const fewest = buildPlan(graph, few, wn)
    // 轉乘次數一樣時，最少轉乘的時間也一樣，只列一種
    return {
      stationId: s.id,
      minutes: fastest.minutes,
      fastest,
      fewestTransfers: fewest.transfers < fastest.transfers ? fewest : null,
    }
  })
}
