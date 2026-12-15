/**
 * 從 TDX 下載台北捷運（TRTC）與新北捷運（NTMC）的原始資料，存到 data/raw/{系統}/{資料集}.json。
 *
 * 用法：
 *   node scripts/download.ts            已下載過的檔案會略過
 *   node scripts/download.ts --force    全部重新下載
 *
 * 金鑰只從 .env 讀取（TDX_CLIENT_ID、TDX_CLIENT_SECRET），不印出。
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const RAW_DIR = join(ROOT, 'data', 'raw')

// 來源：TDX OpenAPI 說明（公共運輸-軌道 v2）的 servers 與 securitySchemes
const BASE_URL = 'https://tdx.transportdata.tw/api/basic'
const TOKEN_URL =
  'https://tdx.transportdata.tw/auth/realms/TDXConnect/protocol/openid-connect/token'

export const RAIL_SYSTEMS = ['TRTC', 'NTMC'] as const

export const DATASETS = [
  // CLAUDE.md 列出的資料集
  'Line',
  'Route',
  'Station',
  'StationOfLine',
  'StationTimeTable',
  'FirstLastTimetable',
  'Frequency',
  'S2STravelTime',
  'LineTransfer',
  // 額外下載：分岔站序
  'StationOfRoute',
] as const

/** 跨系統共站資料只接受合併代碼 TRTC_NTMC（實測 TRTC、NTMC 單獨查詢會回 400）。 */
const SHARED_DATASETS = [{ system: 'TRTC_NTMC', dataset: 'TransferStations' }] as const

/**
 * 國定假日：行政院人事行政總處「中華民國政府行政機關辦公日曆表」（政府資料開放平台 資料集 14718）
 * https://data.gov.tw/dataset/14718
 * 新年度的日曆公布後，把網址加到這裡（網址取自上面資料集頁面的 CSV 下載連結）。
 */
export const HOLIDAY_SOURCES = [
  {
    year: 2026,
    title: '115年中華民國政府行政機關辦公日曆表',
    url: 'https://www.dgpa.gov.tw/FileConversion?filename=dgpa/files/202506/a52331bd-a189-466b-b0f0-cae3062bbf74.csv&nfix=&name=115%e5%b9%b4%e4%b8%ad%e8%8f%af%e6%b0%91%e5%9c%8b%e6%94%bf%e5%ba%9c%e8%a1%8c%e6%94%bf%e6%a9%9f%e9%97%9c%e8%be%a6%e5%85%ac%e6%97%a5%e6%9b%86%e8%a1%a8.csv',
  },
  {
    year: 2027,
    title: '116年中華民國政府行政機關辦公日曆表',
    url: 'https://www.dgpa.gov.tw/FileConversion?filename=dgpa/files/202607/f538b1ff-ba60-4c63-9477-10db8e6612d1.csv&nfix=&name=116%e5%b9%b4%e4%b8%ad%e8%8f%af%e6%b0%91%e5%9c%8b%e6%94%bf%e5%ba%9c%e8%a1%8c%e6%94%bf%e6%a9%9f%e9%97%9c%e8%be%a6%e5%85%ac%e6%97%a5%e6%9b%86%e8%a1%a8_utf8bom.csv',
  },
]

const PAGE_SIZE = 1000
const REQUEST_GAP_MS = 2000 // 每個請求之間的間隔
const MAX_RETRIES = 5

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

function loadCredentials(): { id: string; secret: string } {
  const envPath = join(ROOT, '.env')
  if (!existsSync(envPath)) throw new Error('找不到 .env，請先從 .env.example 複製並填入金鑰')
  process.loadEnvFile(envPath)
  const id = process.env.TDX_CLIENT_ID?.trim()
  const secret = process.env.TDX_CLIENT_SECRET?.trim()
  if (!id || !secret) throw new Error('.env 的 TDX_CLIENT_ID 或 TDX_CLIENT_SECRET 是空的')
  return { id, secret }
}

let token: { value: string; expiresAt: number } | null = null

async function getToken(): Promise<string> {
  if (token && Date.now() < token.expiresAt - 60_000) return token.value
  const { id, secret } = loadCredentials()
  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'client_credentials',
      client_id: id,
      client_secret: secret,
    }),
  })
  if (!res.ok) {
    // 不印出回應內容，避免意外帶出敏感資訊
    throw new Error(`取得 token 失敗：HTTP ${res.status}（請確認 .env 的金鑰是否正確）`)
  }
  const json = (await res.json()) as { access_token: string; expires_in: number }
  token = { value: json.access_token, expiresAt: Date.now() + json.expires_in * 1000 }
  return token.value
}

let lastRequestAt = 0

async function getJson(url: string): Promise<unknown> {
  for (let attempt = 1; ; attempt++) {
    const wait = lastRequestAt + REQUEST_GAP_MS - Date.now()
    if (wait > 0) await sleep(wait)
    lastRequestAt = Date.now()

    const res = await fetch(url, {
      headers: {
        authorization: `Bearer ${await getToken()}`,
        'accept-encoding': 'gzip',
      },
    })
    if (res.ok) return res.json()

    const retryable = res.status === 429 || res.status >= 500
    if (!retryable || attempt >= MAX_RETRIES) {
      const body = (await res.text()).slice(0, 300)
      throw new Error(`HTTP ${res.status}：${url}\n${body}`)
    }
    if (res.status === 401) token = null
    const retryAfter = Number(res.headers.get('retry-after'))
    const backoff = retryAfter > 0 ? retryAfter * 1000 : 2000 * 2 ** (attempt - 1)
    console.warn(`  HTTP ${res.status}，${backoff / 1000} 秒後重試（第 ${attempt} 次）`)
    await sleep(backoff)
  }
}

/** 分頁下載整個資料集（TDX 預設一次只回 30 筆）。 */
async function downloadAll(system: string, dataset: string): Promise<unknown[]> {
  const all: unknown[] = []
  for (let skip = 0; ; skip += PAGE_SIZE) {
    const url =
      `${BASE_URL}/v2/Rail/Metro/${dataset}/${system}` +
      `?$format=JSON&$top=${PAGE_SIZE}&$skip=${skip}`
    const page = await getJson(url)
    if (!Array.isArray(page)) throw new Error(`${dataset}/${system} 回應不是陣列`)
    all.push(...page)
    if (page.length < PAGE_SIZE) break
  }
  return all
}

async function main() {
  const force = process.argv.includes('--force')
  loadCredentials() // 先確認金鑰存在
  const failures: string[] = []

  const jobs = [
    ...RAIL_SYSTEMS.flatMap((system) => DATASETS.map((dataset) => ({ system, dataset }))),
    ...SHARED_DATASETS,
  ]
  for (const { system, dataset } of jobs) {
    mkdirSync(join(RAW_DIR, system), { recursive: true })
    const file = join(RAW_DIR, system, `${dataset}.json`)
    if (existsSync(file) && !force) {
      console.log(`略過（已存在）${system}/${dataset}`)
      continue
    }
    try {
      const rows = await downloadAll(system, dataset)
      const wrapped = { system, dataset, downloadedAt: new Date().toISOString(), rows }
      writeFileSync(file, JSON.stringify(wrapped, null, 1))
      console.log(`完成 ${system}/${dataset}：${rows.length} 筆`)
    } catch (err) {
      failures.push(`${system}/${dataset}`)
      console.error(`失敗 ${system}/${dataset}：${(err as Error).message}`)
    }
  }

  // 國定假日（公開資料，不需要金鑰）
  mkdirSync(join(RAW_DIR, 'holidays'), { recursive: true })
  for (const h of HOLIDAY_SOURCES) {
    const file = join(RAW_DIR, 'holidays', `${h.year}.csv`)
    if (existsSync(file) && !force) {
      console.log(`略過（已存在）holidays/${h.year}`)
      continue
    }
    const res = await fetch(h.url)
    if (!res.ok) {
      failures.push(`holidays/${h.year}`)
      console.error(`失敗 holidays/${h.year}：HTTP ${res.status}`)
      continue
    }
    writeFileSync(file, Buffer.from(await res.arrayBuffer()))
    console.log(`完成 holidays/${h.year}`)
  }

  if (failures.length) {
    console.error(`\n有 ${failures.length} 個資料集下載失敗：${failures.join('、')}`)
    process.exitCode = 1
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => {
    console.error((err as Error).message)
    process.exit(1)
  })
}
