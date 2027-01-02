import { randomBytes } from 'node:crypto'
import { chmodSync, existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { readEnvFile } from './auth.mjs'
import { askHer } from './chat.mjs'
import { createLimiter } from './limit.mjs'
import { createOAuth } from './oauth.mjs'
import { CURRENCIES, createRates } from './rates.mjs'
import { spotifyTheory } from './spotify.mjs'
import { budgetTotal, canOpenBoard, createStore, unassigned } from './store.mjs'

const ROOT = dirname(fileURLToPath(import.meta.url))
const ENV_FILE = join(ROOT, '..', '.env.local')
const store = createStore(join(ROOT, '..', 'data'))
const egpPerEur = createRates()
const sessions = new Map()
const SESSION_MS = 12 * 60 * 60 * 1000
const loginLimit = createLimiter(8, 15 * 60 * 1000)
const socialLimit = createLimiter(30, 15 * 60 * 1000)
const chatLimit = createLimiter(12, 60 * 1000)
const theoryLimit = createLimiter(8, 60 * 1000)
const busy = { chat: 0, theory: 0 }

function accountFromEnv() {
  if (existsSync(ENV_FILE)) chmodSync(ENV_FILE, 0o600)
  const file = readEnvFile(ENV_FILE)
  return {
    email: process.env.ASYA_EMAIL || file.ASYA_EMAIL || '',
    password: process.env.ASYA_PASSWORD || file.ASYA_PASSWORD || '',
  }
}

function clientKey(req) {
  return String(req.socket?.remoteAddress || 'local')
}

function sessionToken(req) {
  const header = String(req.headers.authorization ?? '')
  return header.startsWith('Bearer ') ? header.slice(7) : ''
}

const oauth = createOAuth({ env: (key) => process.env[key] || readEnvFile(ENV_FILE)[key] || '' })

function openSession(user) {
  const now = Date.now()
  for (const [token, session] of sessions) {
    if (session.exp <= now) sessions.delete(token)
  }
  const token = randomBytes(24).toString('hex')
  sessions.set(token, { id: user.id, exp: now + SESSION_MS })
  return token
}

function authCookie(value, seconds) {
  const secure = oauth.origin.startsWith('https:') ? '; Secure' : ''
  return `asiiya-auth=${value}; Path=/api/auth; HttpOnly; SameSite=Lax; Max-Age=${seconds}${secure}`
}

function readAuthCookie(req) {
  const match = String(req.headers.cookie ?? '').match(/(?:^|;\s*)asiiya-auth=([\w-]+)/)
  return match ? match[1] : ''
}

function redirect(res, location, cookie) {
  res.statusCode = 302
  res.setHeader('Cache-Control', 'no-store')
  if (cookie) res.setHeader('Set-Cookie', cookie)
  res.setHeader('Location', location)
  res.end()
}

async function handleSocial(req, res, url) {
  if (req.method === 'GET' && url === '/api/auth/providers') {
    return send(res, 200, { ok: true, providers: oauth.providers() })
  }
  if (req.method === 'POST' && url === '/api/auth/finish') {
    if (req.headers.origin !== oauth.origin) return send(res, 403, { ok: false, error: 'Sign in first.' })
    res.setHeader('Set-Cookie', authCookie('', 0))
    const user = store.getUser(oauth.finish(readAuthCookie(req)))
    if (!user) return send(res, 401, { ok: false, error: 'That sign-in was not accepted.' })
    return send(res, 200, { ok: true, token: openSession(user), user })
  }
  const route = url.match(/^\/api\/auth\/(google|chatgpt)\/(start|callback)$/)
  if (req.method !== 'GET' || !route) return send(res, 404, { ok: false, error: 'Not found.' })
  const failed = `${oauth.origin}/?signin=failed`
  try {
    if (route[2] === 'start') {
      if (!socialLimit(clientKey(req))) return redirect(res, failed)
      const { url: target, binding } = await oauth.start(route[1])
      return redirect(res, target, authCookie(binding, 600))
    }
    const params = new URL(req.url, oauth.origin).searchParams
    const user = store.socialTraveler(await oauth.callback(route[1], params, readAuthCookie(req)))
    if (!user) throw new Error('account')
    return redirect(res, `${oauth.origin}/?signin=done`, authCookie(oauth.handoff(user.id), 60))
  } catch {
    return redirect(res, failed, authCookie('', 0))
  }
}

store.rekeyDesk(accountFromEnv().email, accountFromEnv().password)

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > 200_000) {
        reject(new Error('too large'))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'))
      } catch {
        reject(new Error('bad json'))
      }
    })
    req.on('error', reject)
  })
}

function send(res, status, body) {
  res.statusCode = status
  res.setHeader('content-type', 'application/json')
  res.end(JSON.stringify(body))
}

function sessionUser(req) {
  const token = sessionToken(req)
  const session = sessions.get(token)
  if (!session) return null
  if (session.exp <= Date.now()) {
    sessions.delete(token)
    return null
  }
  return store.getUser(session.id)
}

export function securityHeaders(res) {
  if (res.req?.url?.startsWith('/api/')) res.setHeader('X-Robots-Tag', 'noindex')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('X-Frame-Options', 'DENY')
  res.setHeader('Referrer-Policy', 'no-referrer')
  res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self' ws://localhost:5174 ws://127.0.0.1:5174; frame-ancestors 'none'; base-uri 'self'; form-action 'self'")
}

export async function handleDesk(req, res) {
  const url = req.url?.split('?')[0]
  if (!url?.startsWith('/api/')) return false
  securityHeaders(res)
  try {
    if (url.startsWith('/api/auth/')) {
      await handleSocial(req, res, url)
      return true
    }

    if (req.method === 'POST' && url === '/api/login') {
      const now = Date.now()
      for (const [token, session] of sessions) {
        if (session.exp <= now) sessions.delete(token)
      }
      if (!loginLimit(clientKey(req))) {
        send(res, 429, { ok: false, error: 'Wait a moment and try again.' })
        return true
      }
      const body = await readBody(req)
      const user = store.authenticate(body.email, body.password)
      if (!user) {
        send(res, 401, { ok: false, error: 'That sign-in was not accepted.' })
        return true
      }
      const token = randomBytes(24).toString('hex')
      sessions.set(token, { id: user.id, exp: Date.now() + SESSION_MS })
      send(res, 200, { ok: true, token, user })
      return true
    }

    const user = sessionUser(req)
    if (!user) {
      send(res, 401, { ok: false, error: 'Sign in first.' })
      return true
    }

    if (req.method === 'POST' && url === '/api/logout') {
      sessions.delete(sessionToken(req))
      send(res, 200, { ok: true })
      return true
    }

    if (req.method === 'GET' && url === '/api/me') {
      const budget = store.budgetFor(user.id)
      send(res, 200, {
        ok: true,
        user,
        budget,
        budgetTotal: budgetTotal(budget),
        unassigned: unassigned(budget),
        survey: store.surveyFor(user.id),
        board: store.boardFor(user.id),
        canOpenBoard: canOpenBoard(user),
      })
      return true
    }

    if (req.method === 'POST' && url === '/api/onboarding') {
      const body = await readBody(req)
      const saved = store.completeOnboarding(user.id, body)
      if (!saved) {
        send(res, 400, { ok: false, error: 'Asiiya could not save onboarding.' })
        return true
      }
      send(res, 200, { ok: true, ...saved, canOpenBoard: true })
      return true
    }

    if (req.method === 'POST' && url === '/api/nationality') {
      const moved = store.setNationality(user.id, (await readBody(req)).nationality)
      if (!moved) send(res, 400, { ok: false, error: 'Choose a nationality from the list.' })
      else send(res, 200, { ok: true, user: moved })
      return true
    }

    if (req.method === 'GET' && url === '/api/rate') {
      const rate = await egpPerEur()
      if (rate) send(res, 200, { ok: true, rate })
      else send(res, 503, { ok: false, error: 'The exchange rate is not available.' })
      return true
    }

    if (req.method === 'POST' && url === '/api/budget') {
      const body = await readBody(req)
      const switching = CURRENCIES.includes(body.currency) && body.currency !== store.budgetFor(user.id).currency
      const budget = store.saveBudget(user.id, body, switching ? await egpPerEur() : null)
      if (!budget) {
        send(res, switching ? 503 : 400, { ok: false, error: 'Asiiya could not change the currency.' })
        return true
      }
      send(res, 200, { ok: true, budget, budgetTotal: budgetTotal(budget), unassigned: unassigned(budget) })
      return true
    }

    if (req.method === 'POST' && url === '/api/survey') {
      const body = await readBody(req)
      const survey = store.saveSurvey(user.id, body)
      send(res, 200, { ok: true, survey })
      return true
    }

    if (url === '/api/followups' && (req.method === 'GET' || req.method === 'POST')) {
      const followUps = req.method === 'GET' ? store.followUpsFor(user.id) : store.saveFollowUps(user.id, await readBody(req))
      if (!followUps) send(res, 400, { ok: false, error: 'Asiiya could not save that follow-up.' })
      else send(res, 200, { ok: true, followUps })
      return true
    }

    if (req.method === 'POST' && url === '/api/board') {
      if (!canOpenBoard(user)) {
        send(res, 403, { ok: false, error: 'Finish onboarding before the itinerary.' })
        return true
      }
      const body = await readBody(req)
      const board = store.saveBoard(user.id, body.cards)
      if (!board) {
        send(res, 400, { ok: false, error: 'Asiiya could not save the itinerary.' })
        return true
      }
      send(res, 200, { ok: true, board })
      return true
    }

    if (req.method === 'POST' && url === '/api/chat') {
      if (!chatLimit(user.id) || busy.chat >= 2) {
        send(res, 429, { ok: false, error: 'Wait a moment and try again.' })
        return true
      }
      const body = await readBody(req)
      busy.chat += 1
      try {
        const chat = await askHer(body.text)
        send(res, chat.ok ? 200 : 422, chat)
      } finally {
        busy.chat -= 1
      }
      return true
    }

    if (req.method === 'POST' && url === '/api/theory') {
      if (!theoryLimit(user.id) || busy.theory >= 2) {
        send(res, 429, { ok: false, error: 'Wait a moment and try again.' })
        return true
      }
      const body = await readBody(req)
      busy.theory += 1
      try {
        const theory = await spotifyTheory(body.url)
        send(res, theory.ok ? 200 : 422, theory)
      } finally {
        busy.theory -= 1
      }
      return true
    }

    if (user.role !== 'admin') {
      send(res, 403, { ok: false, error: 'Asiiya keeps this for an admin.' })
      return true
    }

    if (req.method === 'GET' && url === '/api/admin/users') {
      send(res, 200, { ok: true, users: store.listUsers() })
      return true
    }
    if (req.method === 'POST' && url === '/api/admin/users') {
      const body = await readBody(req)
      const created = store.createTraveler(body.email, body.password)
      if (!created) {
        send(res, 400, { ok: false, error: 'Asiiya could not add that traveler.' })
        return true
      }
      send(res, 200, { ok: true, user: created })
      return true
    }
    send(res, 404, { ok: false, error: 'Not found.' })
    return true
  } catch {
    send(res, 400, { ok: false, error: 'That request could not be read.' })
    return true
  }
}

export function asyaApi() {
  return {
    name: 'asya-api',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        securityHeaders(res)
        next()
      })
    },
  }
}
