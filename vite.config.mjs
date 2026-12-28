import fs from 'node:fs'
import path from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

function stripDevFromDistPluginJson() {
  return {
    name: 'strip-dev-from-dist-plugin-json',
    closeBundle() {
      const distPluginPath = path.resolve(process.cwd(), 'dist/plugin.json')
      if (!fs.existsSync(distPluginPath)) return
      const json = JSON.parse(fs.readFileSync(distPluginPath, 'utf-8'))
      if ('development' in json) {
        delete json.development
        fs.writeFileSync(distPluginPath, JSON.stringify(json, null, 2) + '\n', 'utf-8')
      }
    }
  }
}

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), stripDevFromDistPluginJson()],
  base: './',
  build: {
    chunkSizeWarningLimit: 800
  }
})
