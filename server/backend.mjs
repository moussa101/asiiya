import { createServer } from 'node:http'
import { pathToFileURL } from 'node:url'
import { handleDesk } from './api.mjs'

export const BACKEND_PORT = Number(process.env.ASIIYA_BACKEND_PORT || 5175)

export function createBackend() {
  return createServer(async (req, res) => {
    const handled = await handleDesk(req, res)
    if (!handled) {
      res.statusCode = 404
      res.setHeader('content-type', 'application/json')
      res.end(JSON.stringify({ ok: false, error: 'Not found.' }))
    }
  })
}

export function startBackend(port = BACKEND_PORT) {
  const server = createBackend()
  return new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(port, '127.0.0.1', () => resolve(server))
  })
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const server = await startBackend()
  const address = server.address()
  const port = typeof address === 'object' && address ? address.port : BACKEND_PORT
  console.log(`Asiiya backend http://127.0.0.1:${port}`)
}
