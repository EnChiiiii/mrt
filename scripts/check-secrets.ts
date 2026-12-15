/**
 * 檢查 TDX 金鑰沒有進到 Git 歷史、目前的檔案或打包結果（dist/）。
 * 金鑰只在執行時從 .env 讀進記憶體比對，不會印出來。
 * 用法：npm run build && node scripts/check-secrets.ts
 */
import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { ROOT } from './lib/raw.ts'

const ENV = join(ROOT, '.env')
const secrets: [string, string][] = []
if (existsSync(ENV)) {
  process.loadEnvFile(ENV)
  for (const name of ['TDX_CLIENT_ID', 'TDX_CLIENT_SECRET']) {
    const v = process.env[name]
    if (v && v.length >= 8) secrets.push([name, v])
  }
}
if (!secrets.length) console.log('注意：.env 沒有金鑰，只檢查可疑字樣。')

// 不應出現在網站（dist/）裡的字樣
const PATTERNS = ['VITE_TDX', 'client_secret=']

const problems: string[] = []
function scan(where: string, text: string, patterns: string[] = []) {
  for (const [name, v] of secrets) if (text.includes(v)) problems.push(`${where}：含有 ${name} 的值`)
  for (const p of patterns) if (text.includes(p)) problems.push(`${where}：含有「${p}」`)
}

// 1. Git 歷史：所有 commit 的所有變更內容
const history = execFileSync('git', ['log', '--all', '-p', '--no-color'], { cwd: ROOT, maxBuffer: 1 << 30 }).toString()
scan('Git 歷史', history)

// 2. Git 追蹤中的檔案，以及 .env 有沒有被追蹤
const tracked = execFileSync('git', ['ls-files'], { cwd: ROOT }).toString().split('\n').filter(Boolean)
if (tracked.some((f) => f === '.env' || f.startsWith('data/raw/'))) problems.push('.env 或 data/raw/ 被 Git 追蹤了')
for (const f of tracked) scan(f, readFileSync(join(ROOT, f), 'utf8'))

// 3. 打包結果
const DIST = join(ROOT, 'dist')
const walk = (d: string): string[] => readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? walk(join(d, n)) : [join(d, n)]))
if (existsSync(DIST)) for (const f of walk(DIST)) scan(f.slice(ROOT.length + 1), readFileSync(f, 'utf8'), PATTERNS)
else problems.push('找不到 dist/，請先執行 npm run build')

if (problems.length) {
  console.error(`發現 ${problems.length} 個問題：`)
  for (const p of problems) console.error(`- ${p}`)
  process.exit(1)
}
console.log(`通過：Git 歷史（${history.split('\ncommit ').length} 個 commit）、${tracked.length} 個追蹤中的檔案、dist/ 都沒有金鑰（檢查了 ${secrets.length} 個金鑰值）。`)
