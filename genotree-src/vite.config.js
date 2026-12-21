import { defineConfig } from 'vite'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))

// Content-Security-Policy, as GeneTree's tool.html: the built pages may only load GenoTree's own files and send
// nothing to another site (connect-src 'self': the optional server under /api is on the same site); no inline
// script. Added to the built pages only: `npm run dev` injects an inline script for React's hot reload.
export const CSP = "default-src 'self'; script-src 'self'; connect-src 'self'; img-src 'self' data: blob:; "
  + "style-src 'self' 'unsafe-inline'; font-src 'self'; object-src 'none'; form-action 'none'; base-uri 'self'";
const csp = {
  name: 'genotree-csp',
  apply: 'build',
  transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' }],
}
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
    csp,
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
