import react from '@vitejs/plugin-react'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { defineConfig, type Plugin } from 'vite'

/** 規格：示意用的假資料只能在階段 1 使用，正式打包時若仍存在就讓打包失敗。 */
const DEMO_FILE = fileURLToPath(new URL('./src/demo/demoData.ts', import.meta.url))
function noDemoData(): Plugin {
  return {
    name: 'no-demo-data',
    apply: 'build',
    buildStart() {
      if (existsSync(DEMO_FILE)) this.error('src/demo/demoData.ts（示意假資料）還存在，不可正式打包。')
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [noDemoData(), react()],
})
