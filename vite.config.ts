import react from '@vitejs/plugin-react'
import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig, type Plugin } from 'vite'

const ROOT = fileURLToPath(new URL('.', import.meta.url))

/** 規格：示意用的假資料只能在階段 1 使用，正式打包時若仍存在就讓打包失敗。 */
function noDemoData(): Plugin {
  const demo = join(ROOT, 'src/demo/demoData.ts')
  return {
    name: 'no-demo-data',
    apply: 'build',
    buildStart() {
      if (existsSync(demo)) this.error('src/demo/demoData.ts（示意假資料）還存在，不可正式打包。')
    },
  }
}

function listFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name)
    return statSync(p).isDirectory() ? listFiles(p) : [p]
  })
}

/**
 * 產生 dist/sw.js：離線快取的檔案清單，加上所有檔案內容的雜湊當版本。
 * 時刻表或程式有任何變動，版本就會變，手機下次開啟時會換成新的快取。
 */
function serviceWorker(): Plugin {
  return {
    name: 'service-worker',
    apply: 'build',
    generateBundle(_options, bundle) {
      const template = readFileSync(join(ROOT, 'scripts/pwa/sw-template.js'), 'utf8')
      const hash = createHash('sha256').update(template)
      const files = ['./', 'index.html']
      for (const [name, item] of Object.entries(bundle).sort(([a], [b]) => a.localeCompare(b))) {
        hash.update(name)
        hash.update(item.type === 'chunk' ? item.code : item.source)
        if (name !== 'index.html' && !name.endsWith('.map')) files.push(name)
      }
      const publicDir = join(ROOT, 'public')
      for (const file of listFiles(publicDir).sort()) {
        const name = relative(publicDir, file).split('\\').join('/')
        if (name.startsWith('.')) continue
        hash.update(name)
        hash.update(readFileSync(file))
        files.push(name)
      }
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: template
          .replace('__VERSION__', hash.digest('hex').slice(0, 12))
          .replace('__PRECACHE__', JSON.stringify(files)),
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  // 相對路徑：放在網站根目錄或子目錄（例如 GitHub Pages 的 /repo名稱/）都能用
  base: './',
  plugins: [noDemoData(), react(), serviceWorker()],
})
