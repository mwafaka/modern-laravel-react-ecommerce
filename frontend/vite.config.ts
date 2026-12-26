import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// Inside Docker the Vite dev server proxies backend paths to the Nginx
// service. Outside Docker it defaults to the published API port.
const proxyTarget = process.env.VITE_PROXY_TARGET ?? 'http://localhost:8080'

const backendProxy = {
  target: proxyTarget,
  // Keep the browser's Host header so Sanctum sees the SPA as first-party.
  changeOrigin: false,
} as const

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    host: '0.0.0.0',
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': backendProxy,
      '/sanctum': backendProxy,
      '/storage': backendProxy,
      '/up': backendProxy,
      '/docs': backendProxy,
      '/docs-assets': backendProxy,
    },
  },
  preview: {
    host: '0.0.0.0',
    port: 4173,
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    restoreMocks: true,
    // Renders are heavy (jsdom + MSW + router); keep worker count sane in containers
    // and give async queries realistic timeouts so the suite is never timing-flaky.
    maxWorkers: 4,
    testTimeout: 15_000,
    hookTimeout: 15_000,
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html'],
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/main.tsx', 'src/test/**'],
    },
  },
})
