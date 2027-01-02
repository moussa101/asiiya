// Runs the real app and backend from a throwaway copy, so tests never touch data/ or .env.local.
import { cpSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { createServer } from 'vite'
import react from '@vitejs/plugin-react'
import { seoPlugin } from '../seo.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const PORT = 5199
const dir = realpathSync(mkdtempSync(join(tmpdir(), 'asiiya-e2e-')))
const clean = () => rmSync(dir, { recursive: true, force: true })
process.on('exit', clean)
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => process.exit(0))

for (const item of ['server', 'hasher', 'src', 'public', 'index.html', 'package.json']) {
  cpSync(join(ROOT, item), join(dir, item), { recursive: true })
}
symlinkSync(join(ROOT, 'node_modules'), join(dir, 'node_modules'))
for (const key of Object.keys(process.env)) {
  if (/^(ASYA_|ASIIYA_|XAI_|GROK_|GOOGLE_|OPENAI_)/.test(key)) delete process.env[key]
}
writeFileSync(join(dir, '.env.local'), 'ASYA_EMAIL=admin@example.com\nASYA_PASSWORD=e2e-admin\n')

// No outside calls: a fixed exchange rate, and everything else fails.
globalThis.fetch = async (url) => {
  if (String(url).includes('open.er-api.com')) return Response.json({ rates: { EGP: 50 } })
  throw new Error(`Blocked outside request: ${url}`)
}

const load = (name) => import(pathToFileURL(join(dir, 'server', name)).href)
const { createStore } = await load('store.mjs')
const store = createStore(join(dir, 'data'))
store.seedAdmin('admin@example.com', 'e2e-admin')
for (const name of ['trip', 'budget', 'follow', 'nation', 'other', 'mobile']) {
  const user = store.createTraveler(`${name}@example.com`, 'e2e-pass')
  store.completeOnboarding(user.id, { homeCountry: 'Egypt', nationality: 'EG', language: 'en', budgetBand: 100000, currency: 'EGP' })
}
store.createTraveler('new@example.com', 'e2e-pass')
const { handleDesk, securityHeaders } = await load('api.mjs')

const server = await createServer({
  root: dir,
  configFile: false,
  cacheDir: join(dir, '.vite'),
  logLevel: 'error',
  define: { __APP_VERSION__: '"e2e"' },
  server: { host: '127.0.0.1', port: PORT, strictPort: true, hmr: false, fs: { allow: [dir, join(ROOT, 'node_modules')] } },
  plugins: [react(), seoPlugin(`http://127.0.0.1:${PORT}`), {
    name: 'e2e-api',
    configureServer(vite) {
      vite.middlewares.use(async (req, res, next) => {
        // Each test gets its own client address, so the sign-in limit stays real within a test.
        if (req.headers['x-e2e-client']) Object.defineProperty(req.socket, 'remoteAddress', { value: req.headers['x-e2e-client'], configurable: true })
        securityHeaders(res)
        if (!(await handleDesk(req, res))) next()
      })
    },
  }],
})
await server.listen()
console.log(`e2e app on ${PORT}`)
