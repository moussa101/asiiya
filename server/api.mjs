import { randomBytes } from 'node:crypto'
import { spawn } from 'node:child_process'
import { chmodSync, existsSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { callPypalm } from '../../jarvis/bridge/pypalm.mjs'
import { readEnvFile } from './auth.mjs'
import { askHer } from './chat.mjs'
import { scrubbedEnv } from './env.mjs'
import { createLimiter } from './limit.mjs'
import { deskPypalmRoot } from './pypalm-root.mjs'
import { spotifyTheory } from './spotify.mjs'
import { budgetTotal, canOpenBoard, createStore, shouldRecord, unassigned } from './store.mjs'

const ROOT = dirname(fileURLToPath(import.meta.url))
const ENV_FILE = join(ROOT, '..', '.env.local')
const store = createStore(join(ROOT, '..', 'data'))
const sessions = new Map()
const SESSION_MS = 12 * 60 * 60 * 1000
const loginLimit = createLimiter(8, 15 * 60 * 1000)
const chatLimit = createLimiter(12, 60 * 1000)
const theoryLimit = createLimiter(8, 60 * 1000)
const parseLimit = createLimiter(8, 60 * 1000)
const busy = { chat: 0, theory: 0, parse: 0 }

function accountFromEnv() {
  if (existsSync(ENV_FILE)) chmodSync(ENV_FILE, 0o600)
  const file = readEnvFile(ENV_FILE)
  return {
    email: process.env.ASYA_EMAIL || file.ASYA_EMAIL || '',
    password: process.env.ASYA_PASSWORD || file.ASYA_PASSWORD || '',
  }
}

function spawnScrubbed(command, args, options) {
  return spawn(command, args, { ...options, env: scrubbedEnv(options?.env) })
}

function clientKey(req) {
  return String(req.socket?.remoteAddress || 'local')
}

function sessionToken(req) {
  const header = String(req.headers.authorization ?? '')
  return header.startsWith('Bearer ') ? header.slice(7) : ''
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

function envelope(survey) {
  if (!survey) return null
  return {
    place: survey.homeCountry || '',
    lat: survey.lat,
    lon: survey.lon,
    language: survey.language || 'en',
  }
}

export function asyaApi() {
  return {
    name: 'asya-api',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        res.setHeader('X-Content-Type-Options', 'nosniff')
        res.setHeader('X-Frame-Options', 'DENY')
        res.setHeader('Referrer-Policy', 'no-referrer')
        res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self' ws://localhost:5174 ws://127.0.0.1:5174; frame-ancestors 'none'; base-uri 'self'; form-action 'self'")
        next()
      })
      server.middlewares.use(async (req, res, next) => {
        const url = req.url?.split('?')[0]
        if (!url?.startsWith('/api/')) return next()
        try {
          if (req.method === 'POST' && url === '/api/login') {
            const now = Date.now()
            for (const [token, session] of sessions) {
              if (session.exp <= now) sessions.delete(token)
            }
            if (!loginLimit(clientKey(req))) return send(res, 429, { ok: false, error: 'Wait a moment and try again.' })
            const body = await readBody(req)
            const user = store.authenticate(body.email, body.password)
            if (!user) return send(res, 401, { ok: false, error: 'That sign-in was not accepted.' })
            const token = randomBytes(24).toString('hex')
            sessions.set(token, { id: user.id, exp: Date.now() + SESSION_MS })
            return send(res, 200, { ok: true, token, user })
          }

          const user = sessionUser(req)
          if (!user) return send(res, 401, { ok: false, error: 'Sign in first.' })

          if (req.method === 'POST' && url === '/api/logout') {
            sessions.delete(sessionToken(req))
            return send(res, 200, { ok: true })
          }

          if (req.method === 'GET' && url === '/api/me') {
            const budget = store.budgetFor(user.id)
            return send(res, 200, {
              ok: true,
              user,
              budget,
              budgetTotal: budgetTotal(budget),
              unassigned: unassigned(budget),
              survey: store.surveyFor(user.id),
              board: store.boardFor(user.id),
              canOpenBoard: canOpenBoard(user),
            })
          }

          if (req.method === 'POST' && url === '/api/onboarding') {
            const body = await readBody(req)
            const saved = store.completeOnboarding(user.id, body)
            if (!saved) return send(res, 400, { ok: false, error: 'Asiiya could not save onboarding.' })
            return send(res, 200, { ok: true, ...saved, canOpenBoard: true })
          }

          if (req.method === 'POST' && url === '/api/budget') {
            const body = await readBody(req)
            const budget = store.saveBudget(user.id, body)
            return send(res, 200, { ok: true, budget, budgetTotal: budgetTotal(budget), unassigned: unassigned(budget) })
          }

          if (req.method === 'POST' && url === '/api/survey') {
            const body = await readBody(req)
            const survey = store.saveSurvey(user.id, body)
            return send(res, 200, { ok: true, survey })
          }

          if (req.method === 'POST' && url === '/api/board') {
            if (!canOpenBoard(user)) return send(res, 403, { ok: false, error: 'Finish onboarding before the board.' })
            const body = await readBody(req)
            const board = store.saveBoard(user.id, body.cards)
            if (!board) return send(res, 400, { ok: false, error: 'Asiiya could not save the board.' })
            return send(res, 200, { ok: true, board })
          }

          if (req.method === 'POST' && url === '/api/chat') {
            if (!chatLimit(user.id) || busy.chat >= 2) return send(res, 429, { ok: false, error: 'Wait a moment and try again.' })
            const body = await readBody(req)
            busy.chat += 1
            try {
              const chat = await askHer(body.text)
              return send(res, chat.ok ? 200 : 422, chat)
            } finally {
              busy.chat -= 1
            }
          }

          if (req.method === 'POST' && url === '/api/theory') {
            if (!theoryLimit(user.id) || busy.theory >= 2) return send(res, 429, { ok: false, error: 'Wait a moment and try again.' })
            const body = await readBody(req)
            busy.theory += 1
            try {
              const theory = await spotifyTheory(body.url)
              return send(res, theory.ok ? 200 : 422, theory)
            } finally {
              busy.theory -= 1
            }
          }

          if (req.method === 'POST' && url === '/api/parse') {
            if (!canOpenBoard(user)) return send(res, 403, { ok: false, error: 'Finish onboarding before the board.' })
            if (!parseLimit(user.id) || busy.parse >= 1) return send(res, 429, { ok: false, error: 'Wait a moment and try again.' })
            const body = await readBody(req)
            const cards = store.saveBoard(user.id, body.objects) ?? body.objects
            const outDir = mkdtempSync(join(tmpdir(), 'asiiya-board-'))
            busy.parse += 1
            let result
            try {
              result = await callPypalm({
                op: 'parse',
                space_id: user.id,
                width: body.width,
                height: body.height,
                objects: cards,
              }, { root: deskPypalmRoot(), outDir, timeoutMs: 30_000, spawnImpl: spawnScrubbed })
            } finally {
              busy.parse -= 1
            }
            const survey = store.surveyFor(user.id)
            if (result.ok && shouldRecord(survey?.consent)) {
              store.appendCorpus({
                consent: true,
                userId: user.id,
                space: { id: user.id, width: body.width, height: body.height, objects: cards },
                structures: result.structures ?? [],
                envelope: envelope(survey),
              })
            }
            return send(res, result.ok ? 200 : 422, {
              ok: result.ok === true,
              say: result.say ?? '',
              structures: result.structures ?? [],
              error: result.ok ? undefined : 'The board could not be read.',
            })
          }

          if (user.role !== 'admin') return send(res, 403, { ok: false, error: 'Asiiya keeps this for an admin.' })

          if (req.method === 'GET' && url === '/api/admin/users') {
            return send(res, 200, { ok: true, users: store.listUsers() })
          }
          if (req.method === 'POST' && url === '/api/admin/users') {
            const body = await readBody(req)
            const created = store.createTraveler(body.email, body.password)
            if (!created) return send(res, 400, { ok: false, error: 'Asiiya could not add that traveler.' })
            return send(res, 200, { ok: true, user: created })
          }
          if (req.method === 'GET' && url === '/api/admin/corpus') {
            return send(res, 200, { ok: true, count: store.corpusCount() })
          }
          return send(res, 404, { ok: false, error: 'Not found.' })
        } catch {
          return send(res, 400, { ok: false, error: 'That request could not be read.' })
        }
      })
    },
  }
}
