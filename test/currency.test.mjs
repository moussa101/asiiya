import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createRates } from '../server/rates.mjs'
import { createStore } from '../server/store.mjs'

test('budgets keep their currency and convert the band on a switch', () => {
  const store = createStore(mkdtempSync(join(tmpdir(), 'asiiya-cur-')))
  const { id } = store.createTraveler('a@example.com', 'a')
  assert.equal(store.budgetFor(id).currency, 'EUR')
  store.completeOnboarding(id, { nationality: 'EG', budgetBand: 1000, currency: 'EUR' })
  assert.equal(store.saveBudget(id, { food: 5000, currency: 'EGP' }), null)
  assert.equal(store.saveBudget(id, { currency: 'USD' }, 50), null)
  const saved = store.saveBudget(id, { food: 5000, currency: 'EGP' }, 50)
  assert.equal(saved.band, 50000)
  assert.equal(saved.currency, 'EGP')
  assert.equal(store.saveBudget(id, { food: 6000 }).currency, 'EGP')
  assert.equal(store.listUsers()[0].currency, 'EGP')
})

test('the exchange rate is cached and missing rates are reported', async () => {
  let calls = 0
  const rate = createRates(async () => { calls += 1; return Response.json({ rates: { EGP: 50 } }) })
  assert.deepEqual(await Promise.all([rate(), rate()]), [50, 50])
  assert.equal(calls, 1)
  assert.equal(await createRates(async () => { throw new Error('down') })(), null)
})
