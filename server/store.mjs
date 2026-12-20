import { randomBytes } from 'node:crypto'
import { appendFileSync, chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { emailMac, hashPassword, loadPepper, verifyPassword } from './hasher.mjs'

export const EMPTY_BUDGET = { transport: 0, stay: 0, food: 0, buffer: 0, band: 0 }

export function budgetTotal(budget) {
  return ['transport', 'stay', 'food', 'buffer'].reduce((sum, key) => {
    const value = Math.floor(Number(budget?.[key]))
    return sum + (Number.isFinite(value) && value > 0 ? value : 0)
  }, 0)
}

export function unassigned(budget) {
  const band = Math.floor(Number(budget?.band))
  const safeBand = Number.isFinite(band) && band > 0 ? band : 0
  return Math.max(0, safeBand - budgetTotal(budget))
}

export function canOpenBoard(user) {
  return Boolean(user?.onboarded)
}

export function shouldRecord(consent) {
  return consent === true
}

function readJson(path, fallback) {
  try {
    return JSON.parse(readFileSync(path, 'utf8'))
  } catch {
    return fallback
  }
}

function writeJson(path, value) {
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`, { encoding: 'utf8', mode: 0o600 })
  chmodSync(path, 0o600)
}

export const CORPUS_LIMIT = 2000

export function createStore(dir) {
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  chmodSync(dir, 0o700)
  const files = {
    users: join(dir, 'users.json'),
    boards: join(dir, 'boards.json'),
    budgets: join(dir, 'budgets.json'),
    surveys: join(dir, 'surveys.json'),
    corpus: join(dir, 'corpus.jsonl'),
  }
  for (const path of [...Object.values(files), join(dir, 'pepper'), join(dir, 'her-voice.sealed.json'), join(dir, 'show.sealed.json')]) {
    if (existsSync(path)) chmodSync(path, 0o600)
  }

  function users() {
    return readJson(files.users, [])
  }
  function boards() {
    return readJson(files.boards, {})
  }
  function budgets() {
    return readJson(files.budgets, {})
  }
  function surveys() {
    return readJson(files.surveys, {})
  }
  function corpusCount() {
    if (!existsSync(files.corpus)) return 0
    const text = readFileSync(files.corpus, 'utf8').trim()
    if (!text) return 0
    return text.split('\n').length
  }

  const pepper = loadPepper(dir)
  const dummyHash = hashPassword(randomBytes(18).toString('hex'))

  function publicUser(user) {
    return {
      id: user.id,
      role: user.role,
      onboarded: Boolean(user.onboarded),
    }
  }

  return {
    files,
    seedAdmin(email, password) {
      const list = users()
      if (list.length || !email || !password) return null
      const user = {
        id: `admin${randomBytes(4).toString('hex')}`,
        emailMac: emailMac(pepper, email),
        role: 'admin',
        passwordHash: hashPassword(password),
        onboarded: true,
      }
      writeJson(files.users, [user])
      writeJson(files.budgets, { [user.id]: { ...EMPTY_BUDGET } })
      return publicUser(user)
    },
    rekeyDesk(email, password) {
      if (!email || !password) return
      const mac = emailMac(pepper, email)
      const list = users()
      let found = false
      for (const user of list) {
        delete user.email
        if (user.emailMac === mac || (user.role === 'admin' && !found)) {
          user.emailMac = mac
          user.role = 'admin'
          user.passwordHash = hashPassword(password)
          user.onboarded = true
          found = true
        }
      }
      if (!found) {
        list.push({
          id: `admin${randomBytes(4).toString('hex')}`,
          emailMac: mac,
          role: 'admin',
          passwordHash: hashPassword(password),
          onboarded: true,
        })
      }
      writeJson(files.users, list)
    },
    authenticate(email, password) {
      const mac = emailMac(pepper, email)
      const list = users()
      const user = list.find((item) => item.emailMac === mac)
      const ok = verifyPassword(password, user?.passwordHash || dummyHash)
      if (!user || !ok) return null
      if (!String(user.passwordHash).startsWith('pbkdf2-sha256:600000:')) {
        user.passwordHash = hashPassword(password)
        writeJson(files.users, list)
      }
      return publicUser(user)
    },
    getUser(id) {
      const user = users().find((item) => item.id === id)
      return user ? publicUser(user) : null
    },
    listUsers() {
      const money = budgets()
      return users().map((user) => ({
        ...publicUser(user),
        budgetTotal: budgetTotal(money[user.id] ?? EMPTY_BUDGET),
      }))
    },
    createTraveler(email, password) {
      const list = users()
      const mac = email ? emailMac(pepper, email) : ''
      if (!mac || !password || list.some((item) => item.emailMac === mac)) return null
      const user = {
        id: `u${randomBytes(4).toString('hex')}`,
        emailMac: mac,
        role: 'traveler',
        passwordHash: hashPassword(password),
        onboarded: false,
      }
      list.push(user)
      writeJson(files.users, list)
      const money = budgets()
      money[user.id] = { ...EMPTY_BUDGET }
      writeJson(files.budgets, money)
      return publicUser(user)
    },
    completeOnboarding(id, input) {
      const list = users()
      const user = list.find((item) => item.id === id)
      if (!user) return null
      user.onboarded = true
      writeJson(files.users, list)
      const share = input.consentTrain === true && input.sharePlace === true && Number.isFinite(Number(input.lat)) && Number.isFinite(Number(input.lon))
      const survey = {
        homeCountry: String(input.homeCountry ?? '').slice(0, 80),
        language: ['ar', 'en', 'de', 'kk', 'ru'].includes(input.language) ? input.language : 'en',
        month: '',
        partySize: 1,
        consent: input.consentTrain === true,
        lat: share ? Number(input.lat) : null,
        lon: share ? Number(input.lon) : null,
      }
      const all = surveys()
      all[id] = survey
      writeJson(files.surveys, all)
      const money = budgets()
      const band = Math.max(0, Math.floor(Number(input.budgetBand) || 0))
      money[id] = { ...(money[id] ?? EMPTY_BUDGET), band }
      writeJson(files.budgets, money)
      return { user: publicUser(user), survey, budget: money[id] }
    },
    budgetFor(id) {
      return { ...EMPTY_BUDGET, ...(budgets()[id] ?? {}) }
    },
    saveBudget(id, input) {
      const money = budgets()
      const current = { ...EMPTY_BUDGET, ...(money[id] ?? {}) }
      for (const key of ['transport', 'stay', 'food', 'buffer']) {
        const value = Math.floor(Number(input?.[key]))
        current[key] = Number.isFinite(value) && value > 0 ? value : 0
      }
      money[id] = current
      writeJson(files.budgets, money)
      return current
    },
    surveyFor(id) {
      return surveys()[id] ?? null
    },
    saveSurvey(id, input) {
      const current = { ...(surveys()[id] ?? {}) }
      current.month = String(input.month ?? '').slice(0, 40)
      const party = Math.floor(Number(input.partySize))
      current.partySize = Number.isFinite(party) && party > 0 ? party : 1
      current.consent = input.consentTrain === true
      if (!current.consent) {
        current.lat = null
        current.lon = null
      }
      const all = surveys()
      all[id] = current
      writeJson(files.surveys, all)
      return current
    },
    boardFor(id) {
      const stored = boards()[id]
      return Array.isArray(stored) ? stored : null
    },
    saveBoard(id, cards) {
      if (!Array.isArray(cards)) return null
      const all = boards()
      all[id] = cards
      writeJson(files.boards, all)
      return cards
    },
    appendCorpus(record) {
      if (!shouldRecord(record?.consent)) return false
      if (corpusCount() >= CORPUS_LIMIT) return false
      const line = {
        at: new Date().toISOString(),
        userId: record.userId,
        space: record.space,
        structures: record.structures,
        envelope: record.envelope ?? null,
      }
      appendFileSync(files.corpus, `${JSON.stringify(line)}\n`, 'utf8')
      chmodSync(files.corpus, 0o600)
      return true
    },
    corpusCount,
  }
}
