import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createStore } from '../server/store.mjs'

const fresh = () => mkdtempSync(join(tmpdir(), 'asiiya-nat-'))
const db = (dir, code) => JSON.parse(readFileSync(join(dir, 'nationalities', `${code}.json`), 'utf8'))

test('each nationality has its own database and a change moves the trip', () => {
  const dir = fresh()
  const store = createStore(dir)
  const a = store.createTraveler('a@example.com', 'a')
  const b = store.createTraveler('b@example.com', 'b')
  assert.equal(store.completeOnboarding(a.id, { nationality: '../users' }), null)
  store.completeOnboarding(a.id, { nationality: 'EG', budgetBand: 500 })
  store.completeOnboarding(b.id, { nationality: 'KZ', budgetBand: 1000 })
  store.saveBoard(a.id, [{ id: 'stay', label: 'Cairo' }])
  store.saveFollowUps(a.id, { task: 'docs', done: true })
  assert.deepEqual(readdirSync(join(dir, 'nationalities')).sort(), ['EG.json', 'KZ.json'])
  assert.deepEqual(Object.keys(db(dir, 'EG').budgets), [a.id])
  assert.equal(store.setNationality(a.id, 'XX'), null)
  assert.equal(store.setNationality(a.id, 'KZ').nationality, 'KZ')
  assert.equal(existsSync(join(dir, 'nationalities', 'EG.json')), false)
  assert.equal(db(dir, 'KZ').boards[a.id][0].label, 'Cairo')
  assert.deepEqual(store.followUpsFor(a.id).done, ['docs'])
  assert.equal(store.listUsers().find((user) => user.id === b.id).nationality, 'KZ')
})

test('older shared files are split by home country and backed up', () => {
  const dir = fresh()
  writeFileSync(join(dir, 'users.json'), JSON.stringify([{ id: 'a', role: 'traveler', onboarded: true }, { id: 'b', role: 'admin', onboarded: true }]))
  writeFileSync(join(dir, 'surveys.json'), JSON.stringify({ a: { homeCountry: 'مصر' } }))
  writeFileSync(join(dir, 'budgets.json'), JSON.stringify({ a: { food: 5 }, b: { food: 7 } }))
  const store = createStore(dir)
  assert.equal(store.getUser('a').nationality, 'EG')
  assert.equal(db(dir, 'EG').budgets.a.food, 5)
  assert.equal(db(dir, 'unassigned').budgets.b.food, 7)
  assert.equal(existsSync(join(dir, 'budgets.json')), false)
  assert.equal(existsSync(join(dir, 'backup-before-split', 'budgets.json')), true)
})
