import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash, generateKeyPairSync, sign } from 'node:crypto'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createOAuth, verifyIdToken } from '../server/oauth.mjs'
import { createStore } from '../server/store.mjs'

const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
const keys = [{ ...publicKey.export({ format: 'jwk' }), kid: 'k1' }]
const enc = (value) => Buffer.from(JSON.stringify(value)).toString('base64url')
function jwt(claims, alg = 'RS256') {
  const data = `${enc({ alg, kid: 'k1' })}.${enc(claims)}`
  return `${data}.${sign('RSA-SHA256', Buffer.from(data), privateKey).toString('base64url')}`
}
const exp = Math.floor(Date.now() / 1000) + 300

function setup(env) {
  const seen = {}
  const fetchImpl = async (url, options) => {
    const { origin, pathname } = new URL(url)
    if (pathname.includes('well-known/openid')) {
      return Response.json({ issuer: origin, authorization_endpoint: `${origin}/auth`, token_endpoint: `${origin}/token`, jwks_uri: `${origin}/keys` })
    }
    if (pathname === '/keys') return Response.json({ keys })
    seen.body = new URLSearchParams(options.body)
    seen.headers = options.headers
    return Response.json({ id_token: jwt({ iss: origin, aud: 'client', sub: 'person', nonce: seen.nonce, exp }) })
  }
  return { seen, oauth: createOAuth({ env: (key) => env[key] || '', fetchImpl }) }
}

for (const [name, env] of [['google', { GOOGLE_CLIENT_ID: 'client', GOOGLE_CLIENT_SECRET: 's' }], ['chatgpt', { OPENAI_CLIENT_ID: 'client' }]]) {
  test(`${name} sign-in completes once with PKCE`, async () => {
    const { seen, oauth } = setup(env)
    const { url, binding } = await oauth.start(name)
    const q = new URL(url).searchParams
    seen.nonce = q.get('nonce')
    const back = new URLSearchParams({ state: q.get('state'), code: 'c' })
    const identity = await oauth.callback(name, back, binding)
    assert.equal(JSON.parse(identity)[2], 'person')
    assert.equal(createHash('sha256').update(seen.body.get('code_verifier')).digest('base64url'), q.get('code_challenge'))
    await assert.rejects(oauth.callback(name, back, binding))
    const ticket = oauth.handoff('u1')
    assert.equal(oauth.finish(ticket), 'u1')
    assert.equal(oauth.finish(ticket), null)
  })
}

test('a callback from another browser and unconfigured providers are refused', async () => {
  const { oauth } = setup({ OPENAI_CLIENT_ID: 'client', GOOGLE_CLIENT_ID: 'client' })
  assert.deepEqual(oauth.providers(), { google: false, chatgpt: true })
  await assert.rejects(oauth.start('google'))
  const { url } = await oauth.start('chatgpt')
  await assert.rejects(oauth.callback('chatgpt', new URLSearchParams({ state: new URL(url).searchParams.get('state'), code: 'c' }), 'other'))
})

test('bad ID tokens are refused', () => {
  const want = { keys, issuer: 'i', clientId: 'c', nonce: 'n' }
  const good = { iss: 'i', aud: 'c', nonce: 'n', sub: 's', exp }
  assert.equal(verifyIdToken(jwt(good), want).sub, 's')
  for (const bad of [{ iss: 'x' }, { aud: 'x' }, { aud: ['c', 'x'] }, { nonce: 'x' }, { exp: 1 }, { sub: '' }]) {
    assert.throws(() => verifyIdToken(jwt({ ...good, ...bad }), want))
  }
  assert.throws(() => verifyIdToken(jwt(good, 'none'), want))
  const [h, , s] = jwt(good).split('.')
  assert.throws(() => verifyIdToken(`${h}.${enc({ ...good, sub: 'other' })}.${s}`, want))
})

test('social sign-in makes one separate traveler per identity', () => {
  const store = createStore(mkdtempSync(join(tmpdir(), 'asiiya-social-')))
  const admin = store.seedAdmin('admin@example.com', 'admin-secret')
  const first = store.socialTraveler('admin@example.com')
  assert.equal(first.role, 'traveler')
  assert.equal(first.onboarded, false)
  assert.notEqual(first.id, admin.id)
  assert.equal(store.socialTraveler('admin@example.com').id, first.id)
  assert.equal(store.authenticate('x@example.com', 'x'), null)
})
