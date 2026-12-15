import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import UnoCSS from 'unocss/vite'
import { fileURLToPath } from 'node:url'

export default defineConfig({
  root: import.meta.dirname,
  cacheDir: fileURLToPath(new URL('../../../_build/vite/frontend', import.meta.url)),
  base: './',
  plugins: [react(), UnoCSS({ configFile: false })],
  build: {
    target: 'es2022',
    emptyOutDir: false,
    rollupOptions: {
      input: {
        sidebar: fileURLToPath(new URL('./index.html', import.meta.url)),
        canvasPreview: fileURLToPath(new URL('./CanvasPreviewPlayer.ts', import.meta.url)),
      },
      output: {
        entryFileNames: '[name].js',
        assetFileNames: (asset) =>
          asset.names.some((name) => name.endsWith('.css'))
            ? 'sidebar.css'
            : 'assets/[name]-[hash][extname]',
      },
    },
  },
})
