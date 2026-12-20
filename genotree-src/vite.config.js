import { defineConfig } from 'vite'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// GenoTree inside GeneTree: a static site, served by GitHub Pages at
// /GeneTree/genotree/. The GitHub Action (.github/workflows/pages.yml) runs
// `npm run build` and publishes dist/ as genotree/.
// Relative paths, so the build works under any address.
export default defineConfig({
  base: './',
  // src/utils/freeTextFamily.js reads GeneTree's ../js/text-family.js
  server: { fs: { allow: ['..'] } },
  plugins: [
    react(),
    tailwindcss(),
  ],
  build: {
    rollupOptions: {
      // One page per tool, plus index.html to choose one.
      input: {
        index:         resolve(__dirname, 'index.html'),
        tool:          resolve(__dirname, 'tool.html'),
        questionnaire: resolve(__dirname, 'questionnaire.html'),
        biometrie:     resolve(__dirname, 'biometrie.html'),
      },
    },
  },
})
