import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // Khi dev, mọi request /api được chuyển sang NestJS (cổng 3000)
    proxy: {
      '/api': 'http://localhost:3000',
    },
  },
})
