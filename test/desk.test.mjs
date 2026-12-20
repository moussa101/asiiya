import { test } from 'node:test'
import assert from 'node:assert/strict'
import { pbkdf2Sync, randomBytes } from 'node:crypto'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { readFileSync } from 'node:fs'
import { hashPassword, verifyPassword } from '../server/hasher.mjs'
import { CORPUS_LIMIT, budgetTotal, canOpenBoard, createStore, shouldRecord, unassigned } from '../server/store.mjs'

test('new password hashes use 600000 rounds and still verify', () => {
  const stored = hashPassword('round-check')
  assert.equal(stored.startsWith('pbkdf2-sha256:600000:'), true)
  assert.equal(verifyPassword('round-check', stored), true)
  assert.equal(verifyPassword('wrong', stored), false)
  const salt = randomBytes(16)
  const dk = pbkdf2Sync('old-pass', salt, 210000, 32, 'sha256')
  const older = `pbkdf2-sha256:210000:${salt.toString('hex')}:${dk.toString('hex')}`
  assert.equal(verifyPassword('old-pass', older), true)
})

test('budget lines add up and the remainder is unassigned', () => {
  const budget = { transport: 400, stay: 700, food: 200, buffer: 100, band: 2000 }
  assert.equal(budgetTotal(budget), 1400)
  assert.equal(unassigned(budget), 600)
})

test('the board stays closed until onboarding, and consent gates the corpus', () => {
  assert.equal(canOpenBoard({ onboarded: false }), false)
  assert.equal(canOpenBoard({ onboarded: true }), true)
  assert.equal(shouldRecord(true), true)
  assert.equal(shouldRecord(false), false)
})

test('two travelers keep separate boards and budgets', () => {
  const store = createStore(mkdtempSync(join(tmpdir(), 'asiiya-store-')))
  store.seedAdmin('info@asya-holidays.com', 'admin-secret')
  const alpha = store.createTraveler('alpha@asya-holidays.com', 'alpha-secret')
  const beta = store.createTraveler('beta@asya-holidays.com', 'beta-secret')
  store.completeOnboarding(alpha.id, { homeCountry: 'Egypt', language: 'en', budgetBand: 2000, consentTrain: false, sharePlace: false })
  store.completeOnboarding(beta.id, { homeCountry: 'Germany', language: 'de', budgetBand: 8000, consentTrain: true, sharePlace: true, lat: 50.1, lon: 11.5 })
  store.saveBoard(alpha.id, [{ id: 'home', x: 10, y: 10, width: 40, height: 30, color: '#3DD6C6', label: 'Home' }])
  store.saveBudget(beta.id, { transport: 100, stay: 200, food: 50, buffer: 25 })
  assert.equal(store.boardFor(beta.id), null)
  assert.equal(store.budgetFor(alpha.id).band, 2000)
  assert.equal(store.surveyFor(alpha.id).lat, null)
  assert.equal(store.surveyFor(beta.id).lat, 50.1)
  assert.equal(store.appendCorpus({ consent: false, userId: alpha.id }), false)
  assert.equal(store.corpusCount(), 0)
  assert.equal(store.appendCorpus({ consent: true, userId: beta.id, space: { id: beta.id }, structures: [], envelope: { language: 'de' } }), true)
  assert.equal(store.corpusCount(), 1)
  const listed = store.listUsers()
  assert.equal(listed.find((item) => item.id === beta.id).budgetTotal, 375)
  assert.equal(listed.every((item) => item.passwordHash === undefined && item.email === undefined), true)
  assert.equal(store.authenticate('alpha@asya-holidays.com', 'alpha-secret')?.id, alpha.id)
  assert.equal(store.authenticate('alpha@asya-holidays.com', 'wrong'), null)
  assert.equal(store.authenticate('missing@asya-holidays.com', 'alpha-secret'), null)
  const saved = readFileSync(store.files.users, 'utf8')
  assert.equal(saved.includes('@'), false)
  assert.equal(saved.includes('alpha-secret'), false)
})

test('the corpus stops at the row limit', () => {
  const store = createStore(mkdtempSync(join(tmpdir(), 'asiiya-corpus-')))
  for (let index = 0; index < CORPUS_LIMIT; index += 1) {
    assert.equal(store.appendCorpus({ consent: true, userId: 'u1', space: { id: 'u1' }, structures: [] }), true)
  }
  assert.equal(store.appendCorpus({ consent: true, userId: 'u1', space: { id: 'u1' }, structures: [] }), false)
  assert.equal(store.corpusCount(), CORPUS_LIMIT)
})

test('English, German, Kazakh, and Russian are installed with the same words', () => {
  const source = readFileSync(new URL('../src/i18n/en.ts', import.meta.url), 'utf8')
  const english = [...source.matchAll(/^  (\w+):/gm)].map((match) => match[1])
  for (const name of ['de.json', 'kk.json', 'ru.json']) {
    const pack = JSON.parse(readFileSync(new URL(`../src/i18n/${name}`, import.meta.url), 'utf8'))
    assert.deepEqual(Object.keys(pack).sort(), [...english].sort())
    assert.equal(pack.brand, 'Asiiya')
    assert.equal(pack.desk.includes('Asiiya'), true)
    assert.equal(pack.downloadGerman, undefined)
  }
})
