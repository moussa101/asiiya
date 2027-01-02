import { createHmac, randomBytes } from 'node:crypto'
import { chmodSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { CURRENCIES, convert } from './rates.mjs'
import { emailMac, hashPassword, loadPepper, verifyPassword } from './hasher.mjs'

export const EMPTY_BUDGET = { transport: 0, stay: 0, food: 0, buffer: 0, band: 0, currency: 'EUR' }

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

function readJson(path, fallback) {
  try {
    return JSON.parse(readFileSync(path, 'utf8'))
  } catch {
    return fallback
  }
}

function writeJson(path, value) {
  const temp = `${path}.tmp`
  writeFileSync(temp, `${JSON.stringify(value, null, 2)}\n`, { encoding: 'utf8', mode: 0o600 })
  chmodSync(temp, 0o600)
  renameSync(temp, path)
}

export const COUNTRIES = new Set(JSON.parse(readFileSync(new URL('../src/countries.json', import.meta.url), 'utf8')))
const TABLES = ['boards', 'budgets', 'surveys', 'followups']
const UNASSIGNED = 'unassigned'

// Matches free-text countries saved before travelers picked one from a list.
function countryCode(text) {
  const wanted = String(text ?? '').trim().toLowerCase()
  if (!wanted) return null
  for (const lang of ['en', 'kk', 'ru', 'ar']) {
    const names = new Intl.DisplayNames(lang, { type: 'region' })
    for (const code of COUNTRIES) if (code.toLowerCase() === wanted || names.of(code).toLowerCase() === wanted) return code
  }
  return null
}

export const STOPS = ['home', 'outbound', 'stay', 'return']

// Older boards also held coordinates. Only the stop and its name are kept.
function stops(cards) {
  return STOPS.flatMap((id) => {
    const card = cards.find((item) => item?.id === id)
    return card ? [{ id, label: String(card.label ?? '').trim().slice(0, 24) }] : []
  })
}

function tripDetails(survey) {
  if (!survey) return null
  const { homeCountry, language, month, partySize } = survey
  return { homeCountry, language, month, partySize }
}
export const SOCIAL_LIMIT = 1000
export const FOLLOW_UP_TASKS = ['docs', 'transport', 'stay']

export function createStore(dir) {
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  chmodSync(dir, 0o700)
  const files = {
    users: join(dir, 'users.json'),
    nationalities: join(dir, 'nationalities'),
  }
  mkdirSync(files.nationalities, { recursive: true, mode: 0o700 }); chmodSync(files.nationalities, 0o700)
  for (const path of [files.users, join(dir, 'corpus.jsonl'), join(dir, 'pepper'), join(dir, 'her-voice.sealed.json'), join(dir, 'show.sealed.json')]) {
    if (existsSync(path)) chmodSync(path, 0o600)
  }

  function users() {
    return readJson(files.users, [])
  }

  // Each nationality has its own database. users.json only says which one holds a traveler.
  const dbPath = (code) => join(files.nationalities, `${COUNTRIES.has(code) ? code : UNASSIGNED}.json`)
  const dbCodes = () => readdirSync(files.nationalities).filter((name) => name.endsWith('.json')).map((name) => name.slice(0, -5))
  function readDb(code) {
    const path = dbPath(code)
    // A damaged database must stop the write, or the next save would erase it.
    const db = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : {}
    return Object.fromEntries(TABLES.map((table) => [table, db[table] ?? {}]))
  }
  function writeDb(code, db) {
    if (TABLES.some((table) => Object.keys(db[table]).length)) writeJson(dbPath(code), db)
    else rmSync(dbPath(code), { force: true })
  }
  const homes = () => new Map(users().map((user) => [user.id, user.nationality ?? UNASSIGNED]))
  const readOne = (table, id) => readDb(homes().get(id) ?? UNASSIGNED)[table][id]
  function readAll(table) {
    const where = homes()
    const all = {}
    for (const code of dbCodes()) {
      for (const [id, value] of Object.entries(readDb(code)[table])) if ((where.get(id) ?? UNASSIGNED) === code) all[id] = value
    }
    return all
  }
  function writeAll(table, all) {
    const where = homes()
    const groups = {}
    for (const [id, value] of Object.entries(all)) (groups[where.get(id) ?? UNASSIGNED] ??= {})[id] = value
    for (const code of new Set([...dbCodes(), ...Object.keys(groups)])) {
      const db = readDb(code)
      const next = groups[code] ?? {}
      if (JSON.stringify(db[table]) === JSON.stringify(next)) continue
      writeDb(code, { ...db, [table]: next })
    }
  }
  // Copy first, then repoint the account, then drop the old copy, so a crash loses nothing.
  function moveTo(id, code) {
    const list = users()
    const user = list.find((item) => item.id === id)
    if (!user || !COUNTRIES.has(code)) return false
    const from = user.nationality ?? UNASSIGNED
    if (from === code) return true
    const source = readDb(from)
    const target = readDb(code)
    for (const table of TABLES) if (source[table][id] !== undefined) target[table][id] = source[table][id]
    writeDb(code, target)
    user.nationality = code
    writeJson(files.users, list)
    for (const table of TABLES) delete source[table][id]
    writeDb(from, source)
    return true
  }

  const legacy = TABLES.filter((table) => existsSync(join(dir, `${table}.json`)))
  if (legacy.length) {
    const backup = join(dir, 'backup-before-split')
    mkdirSync(backup, { recursive: true, mode: 0o700 })
    const list = users()
    const old = Object.fromEntries(legacy.map((table) => [table, JSON.parse(readFileSync(join(dir, `${table}.json`), 'utf8'))]))
    for (const user of list) user.nationality ??= countryCode(old.surveys?.[user.id]?.homeCountry) ?? undefined
    const where = new Map(list.map((user) => [user.id, user.nationality ?? UNASSIGNED]))
    for (const table of legacy) {
      for (const [id, value] of Object.entries(old[table])) {
        const code = where.get(id) ?? UNASSIGNED
        const db = readDb(code)
        db[table][id] ??= value
        writeDb(code, db)
      }
    }
    writeJson(files.users, list)
    for (const table of legacy) renameSync(join(dir, `${table}.json`), join(backup, `${table}.json`))
  }

  const boards = () => readAll('boards')
  const budgets = () => readAll('budgets')
  const surveys = () => readAll('surveys')

  const pepper = loadPepper(dir)
  const dummyHash = hashPassword(randomBytes(18).toString('hex'))

  function publicUser(user) {
    return {
      id: user.id,
      role: user.role,
      onboarded: Boolean(user.onboarded),
      nationality: user.nationality ?? null,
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
      writeAll('budgets', { [user.id]: { ...EMPTY_BUDGET } })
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
        currency: money[user.id]?.currency ?? 'EUR',
      }))
    },
    // Accounts are keyed by provider identity only. They never join a password or admin account.
    socialTraveler(identity) {
      if (!identity) return null
      const identityMac = createHmac('sha256', pepper).update(`identity:${identity}`).digest('hex')
      const list = users()
      const known = list.find((item) => item.identityMac === identityMac)
      if (known) return known.role === 'traveler' ? publicUser(known) : null
      if (list.filter((item) => item.identityMac).length >= SOCIAL_LIMIT) return null
      const user = { id: `u${randomBytes(8).toString('hex')}`, identityMac, role: 'traveler', onboarded: false }
      list.push(user)
      writeJson(files.users, list)
      const money = budgets()
      money[user.id] = { ...EMPTY_BUDGET }
      writeAll('budgets', money)
      return publicUser(user)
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
      writeAll('budgets', money)
      return publicUser(user)
    },
    completeOnboarding(id, input) {
      const list = users()
      const user = list.find((item) => item.id === id)
      if (!user || !COUNTRIES.has(input.nationality)) return null
      moveTo(id, input.nationality)
      user.nationality = input.nationality
      user.onboarded = true
      writeJson(files.users, list)
      const survey = {
        homeCountry: String(input.homeCountry ?? '').slice(0, 80),
        language: ['ar', 'en', 'kk', 'ru'].includes(input.language) ? input.language : 'en',
        month: '',
        partySize: 1,
      }
      const all = surveys()
      all[id] = survey
      writeAll('surveys', all)
      const money = budgets()
      const band = Math.max(0, Math.floor(Number(input.budgetBand) || 0))
      money[id] = { ...EMPTY_BUDGET, ...(money[id] ?? {}), band, currency: CURRENCIES.includes(input.currency) ? input.currency : 'EUR' }
      writeAll('budgets', money)
      return { user: publicUser(user), survey, budget: money[id] }
    },
    setNationality(id, code) {
      return moveTo(id, code) ? publicUser(users().find((item) => item.id === id)) : null
    },
    budgetFor(id) {
      return { ...EMPTY_BUDGET, ...(readOne('budgets', id) ?? {}) }
    },
    saveBudget(id, input, rate = null) {
      const money = budgets()
      const current = { ...EMPTY_BUDGET, ...(money[id] ?? {}) }
      const currency = input?.currency ?? current.currency
      if (!CURRENCIES.includes(currency)) return null
      if (currency !== current.currency) {
        if (current.band > 0 && !rate) return null
        current.band = convert(current.band, current.currency, currency, rate)
        current.currency = currency
      }
      for (const key of ['transport', 'stay', 'food', 'buffer']) {
        const value = Math.floor(Number(input?.[key]))
        current[key] = Number.isFinite(value) && value > 0 ? value : 0
      }
      money[id] = current
      writeAll('budgets', money)
      return current
    },
    surveyFor(id) {
      return tripDetails(readOne('surveys', id))
    },
    saveSurvey(id, input) {
      const current = tripDetails(surveys()[id]) ?? {}
      current.month = String(input.month ?? '').slice(0, 40)
      const party = Math.floor(Number(input.partySize))
      current.partySize = Number.isFinite(party) && party > 0 ? party : 1
      const all = surveys()
      all[id] = current
      writeAll('surveys', all)
      return current
    },
    followUpsFor(id) {
      const saved = readOne('followups', id) ?? {}
      return { done: saved.done ?? [], feedback: saved.feedback ?? null }
    },
    saveFollowUps(id, input) {
      const all = readAll('followups')
      const current = { done: [], feedback: null, ...all[id] }
      if (input?.task !== undefined) {
        if (!FOLLOW_UP_TASKS.includes(input.task) || typeof input.done !== 'boolean') return null
        const rest = current.done.filter((task) => task !== input.task)
        current.done = input.done ? [...rest, input.task] : rest
      } else if (input?.feedback) {
        const { rating, comment } = input.feedback
        if (!Number.isInteger(rating) || rating < 1 || rating > 5) return null
        current.feedback = { rating, comment: String(comment ?? '').trim().slice(0, 500), at: new Date().toISOString() }
      } else return null
      all[id] = current
      writeAll('followups', all)
      return current
    },
    boardFor(id) {
      const stored = readOne('boards', id)
      return Array.isArray(stored) ? stops(stored) : null
    },
    saveBoard(id, cards) {
      if (!Array.isArray(cards)) return null
      const all = boards()
      const next = stops(cards)
      if (!next.length) return null
      all[id] = next
      writeAll('boards', all)
      return next
    },
  }
}
