import { test } from 'node:test'
import assert from 'node:assert/strict'
import { checkLogin, loadEnv, sameSecret } from '../server/auth.mjs'

test('quoted env values keep symbols', () => {
  const env = loadEnv("ASYA_EMAIL=info@asya-holidays.com\nASYA_PASSWORD='a&b=c+d'\n")
  assert.equal(env.ASYA_EMAIL, 'info@asya-holidays.com')
  assert.equal(env.ASYA_PASSWORD, 'a&b=c+d')
})

test('sign-in accepts only the full pair', () => {
  const expected = { email: 'info@asya-holidays.com', password: 'local-secret' }
  assert.equal(checkLogin({ email: 'info@asya-holidays.com', password: 'local-secret' }, expected), true)
  assert.equal(checkLogin({ email: 'other@asya-holidays.com', password: 'local-secret' }, expected), false)
  assert.equal(checkLogin({ email: 'info@asya-holidays.com', password: 'nope' }, expected), false)
  assert.equal(checkLogin({ email: '', password: '' }, { email: '', password: '' }), false)
  assert.equal(sameSecret('a', 'ab'), false)
})
