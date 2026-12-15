import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'

export default defineConfig({
  root: import.meta.dirname,
  cacheDir: fileURLToPath(new URL('../../../_build/vite/preview', import.meta.url)),
  base: '/QuillKit/',
  plugins: [react()],
  define: {
    'PreviewPage.builtAt': JSON.stringify(new Date().toISOString()),
  },
  build: {
    target: 'es2022',
    outDir: fileURLToPath(new URL('../../../_build/preview/site', import.meta.url)),
    emptyOutDir: true,
    sourcemap: false,
  },
  preview: { host: '127.0.0.1', port: 4173, strictPort: true },
})
