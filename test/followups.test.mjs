import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createStore } from '../server/store.mjs'

test('follow-ups and feedback persist per traveler', () => {
  const dir = mkdtempSync(join(tmpdir(), 'asiiya-fu-'))
  const store = createStore(dir)
  store.saveFollowUps('a', { task: 'docs', done: true })
  store.saveFollowUps('a', { task: 'docs', done: true })
  store.saveFollowUps('a', { feedback: { rating: 4, comment: 'x'.repeat(900) } })
  const again = createStore(dir).followUpsFor('a')
  assert.deepEqual(again.done, ['docs'])
  assert.equal(again.feedback.comment.length, 500)
  assert.deepEqual(store.followUpsFor('b'), { done: [], feedback: null })
  assert.deepEqual(store.saveFollowUps('a', { task: 'docs', done: false }).done, [])
  for (const bad of [{}, { task: 'nope', done: true }, { feedback: { rating: 9 } }]) assert.equal(store.saveFollowUps('a', bad), null)
})
