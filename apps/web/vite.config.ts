import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import { tanstackRouter } from '@tanstack/router-plugin/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  // tanstackRouter must run before react(): it writes routeTree.gen.ts.
  plugins: [tanstackRouter({ target: 'react', autoCodeSplitting: true }), react(), tailwindcss()],
  resolve: {
    alias: { '@': path.resolve(import.meta.dirname, 'src') },
  },
  // The Content-Security-Policy only allows fonts from files, not inlined ones.
  build: { assetsInlineLimit: 0 },
  server: {
    port: 5175,
    strictPort: true,
    // `changeOrigin: false`: the API compares the address of the page with the one it is asked at.
    proxy: {
      '/api': { target: 'http://localhost:3335', changeOrigin: false, ws: true },
      '/auth': { target: 'http://localhost:3335', changeOrigin: false },
    },
  },
})
