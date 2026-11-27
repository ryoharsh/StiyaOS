import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import electron from 'vite-plugin-electron/simple'

// Fixed upstream: browser previews can read the same feed without CORS proxies.
const rssProxy = {
  '/api/rss/ndtvnews-trending-news': {
    target: 'https://feeds.feedburner.com',
    changeOrigin: true,
    rewrite: () => '/ndtvnews-trending-news',
    timeout: 8000,
    proxyTimeout: 8000,
  },
}

// https://vite.dev/config/
export default defineConfig({
  // Electron loads the production build from file://, not a web server root.
  base: './',
  plugins: [
    react(),
    tailwindcss(),
    electron({
      main: {
        entry: 'electron/main.js',
        vite: {
          build: {
            outDir: 'dist-electron',
          },
        },
      },
      preload: {
        input: 'electron/preload.js',
        vite: {
          build: {
            outDir: 'dist-electron',
          },
        },
      },
    }),
  ],
  server: { proxy: rssProxy },
  preview: { proxy: rssProxy },
})
