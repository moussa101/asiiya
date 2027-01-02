import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { asyaApi } from './server/api.mjs'
import { readEnvFile } from './server/auth.mjs'
import { PUBLIC_SITE, seoPlugin, siteOrigin } from './seo.mjs'

const version = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')).version

export default defineConfig(({ command, isPreview }) => ({
  define: {
    __APP_VERSION__: JSON.stringify(version),
  },
  plugins: [react(), asyaApi(), seoPlugin(siteOrigin(process.env.ASIIYA_SITE_URL || (command === 'build' || isPreview ? PUBLIC_SITE : process.env.ASIIYA_ORIGIN || readEnvFile('.env.local').ASIIYA_ORIGIN)))],
  server: {
    port: 5174,
    strictPort: true,
    cors: false,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:5175',
        changeOrigin: false,
      },
    },
    fs: {
      deny: [
        '.env',
        '.env.*',
        '*.{crt,pem,key,p12,pfx,cer,der}',
        '.npmrc',
        '.yarnrc.yml',
        '**/.git/**',
        '**/data/**',
        '**/data',
      ],
    },
  },
}))
