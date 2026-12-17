import { randomBytes } from 'node:crypto'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { callPypalm } from '../../jarvis/bridge/pypalm.mjs'
import { readEnvFile } from './auth.mjs'
import { askHer } from './chat.mjs'
import { spotifyTheory } from './spotify.mjs'
import { budgetTotal, canOpenBoard, createStore, shouldRecord, unassigned } from './store.mjs'

const ROOT = dirname(fileURLToPath(import.meta.url))
const store = createStore(join(ROOT, '..', 'data'))
const sessions = new Map()

function accountFromEnv() {
  const file = readEnvFile(join(ROOT, '..', '.env.local'))
  return {
    email: process.env.ASYA_EMAIL || file.ASYA_EMAIL || '',
    password: process.env.ASYA_PASSWORD || file.ASYA_PASSWORD || '',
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
  const header = String(req.headers.authorization ?? '')
  const token = header.startsWith('Bearer ') ? header.slice(7) : ''
  const id = sessions.get(token)
  if (!id) return null
  return store.getUser(id)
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
      server.middlewares.use(async (req, res, next) => {
        const url = req.url?.split('?')[0]
        if (!url?.startsWith('/api/')) return next()
        try {
          if (req.method === 'POST' && url === '/api/login') {
            const body = await readBody(req)
            const user = store.authenticate(body.email, body.password)
            if (!user) return send(res, 401, { ok: false, error: 'That sign-in was not accepted.' })
            const token = randomBytes(24).toString('hex')
            sessions.set(token, user.id)
            return send(res, 200, { ok: true, token, user })
          }

          const user = sessionUser(req)
          if (!user) return send(res, 401, { ok: false, error: 'Sign in first.' })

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
            const body = await readBody(req)
            const chat = await askHer(body.text)
            return send(res, chat.ok ? 200 : 422, chat)
          }

          if (req.method === 'POST' && url === '/api/theory') {
            const body = await readBody(req)
            const theory = await spotifyTheory(body.url)
            return send(res, theory.ok ? 200 : 422, theory)
          }

          if (req.method === 'POST' && url === '/api/parse') {
            if (!canOpenBoard(user)) return send(res, 403, { ok: false, error: 'Finish onboarding before the board.' })
            const body = await readBody(req)
            const cards = store.saveBoard(user.id, body.objects) ?? body.objects
            const outDir = mkdtempSync(join(tmpdir(), 'asiiya-board-'))
            const result = await callPypalm({
              op: 'parse',
              space_id: user.id,
              width: body.width,
              height: body.height,
              objects: cards,
            }, { outDir, timeoutMs: 30_000 })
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
              error: result.ok ? undefined : result.error,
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
