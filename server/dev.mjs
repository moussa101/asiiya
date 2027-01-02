import { spawn } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { BACKEND_PORT, startBackend } from './backend.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const backend = await startBackend()
console.log(`Asiiya backend http://127.0.0.1:${BACKEND_PORT}`)

const vite = spawn(join(ROOT, 'node_modules', '.bin', 'vite'), ['--port', '5174', '--strictPort'], {
  cwd: ROOT,
  stdio: 'inherit',
})

function stop() {
  vite.kill('SIGTERM')
  backend.close()
}

vite.on('exit', (code) => {
  backend.close()
  process.exit(code ?? 0)
})

process.on('SIGINT', stop)
process.on('SIGTERM', stop)
