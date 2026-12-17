import assert from 'node:assert/strict'
import test from 'node:test'
import { openSealed, seal } from '../server/seal.mjs'

test('a sealed note opens only with the same secret', () => {
  const packed = seal('hello', 'pepper')
  assert.equal(openSealed(packed, 'pepper'), 'hello')
  assert.equal(JSON.stringify(packed).includes('hello'), false)
  assert.throws(() => openSealed(packed, 'other'))
  assert.throws(() => openSealed({ ...packed, mac: 'ab' }, 'pepper'))
})
