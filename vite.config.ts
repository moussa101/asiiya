import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { asyaApi } from './server/api.mjs'

export default defineConfig({
  plugins: [react(), asyaApi()],
  server: { port: 5174, strictPort: true },
})
