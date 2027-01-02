import { createHash, createPublicKey, randomBytes, verify } from 'node:crypto'
import { sameSecret } from './auth.mjs'

const PROVIDERS = {
  google: { issuer: 'https://accounts.google.com', env: 'GOOGLE', scope: 'openid', needsSecret: true, auth: 'post' },
  chatgpt: { issuer: 'https://auth.openai.com', env: 'OPENAI', scope: 'openid profile email', needsSecret: false, auth: 'basic' },
}
const FLOW_MS = 10 * 60 * 1000
const HANDOFF_MS = 60 * 1000
const MAX_PENDING = 500

const random = () => randomBytes(32).toString('base64url')
const formEncode = (value) => new URLSearchParams({ v: value }).toString().slice(2)

export function verifyIdToken(token, { keys, issuer, clientId, nonce, now = Date.now() }) {
  const parts = String(token ?? '').split('.')
  if (parts.length !== 3) throw new Error('token')
  const [head, body, sig] = parts
  const header = JSON.parse(Buffer.from(head, 'base64url').toString())
  if (header.alg !== 'RS256') throw new Error('alg')
  const jwk = keys.find((key) => key.kty === 'RSA' && key.kid === header.kid && (!key.use || key.use === 'sig'))
  if (!jwk) throw new Error('key')
  const key = createPublicKey({ key: jwk, format: 'jwk' })
  if (!verify('RSA-SHA256', Buffer.from(`${head}.${body}`), key, Buffer.from(sig, 'base64url'))) throw new Error('signature')
  const claims = JSON.parse(Buffer.from(body, 'base64url').toString())
  const audience = Array.isArray(claims.aud) ? claims.aud : [claims.aud]
  if (claims.iss !== issuer) throw new Error('iss')
  if (!audience.includes(clientId)) throw new Error('aud')
  if ((audience.length > 1 || claims.azp !== undefined) && claims.azp !== clientId) throw new Error('azp')
  if (typeof claims.exp !== 'number' || claims.exp * 1000 <= now) throw new Error('exp')
  if (!sameSecret(claims.nonce, nonce)) throw new Error('nonce')
  if (typeof claims.sub !== 'string' || !claims.sub) throw new Error('sub')
  return claims
}

export function createOAuth({ env, fetchImpl = fetch }) {
  const origin = new URL(env('ASIIYA_ORIGIN') || 'http://localhost:5174').origin
  const flows = new Map()
  const handoffs = new Map()
  const discovered = new Map()

  function config(name) {
    if (!Object.hasOwn(PROVIDERS, name)) return null
    const provider = PROVIDERS[name]
    const clientId = env(`${provider.env}_CLIENT_ID`)
    const secret = env(`${provider.env}_CLIENT_SECRET`)
    if (!clientId || (provider.needsSecret && !secret)) return null
    return { ...provider, name, clientId, secret, redirectUri: `${origin}/api/auth/${name}/callback` }
  }

  async function getJson(url, options = {}) {
    const response = await fetchImpl(url, { ...options, redirect: 'error', signal: AbortSignal.timeout(10_000) })
    if (!response.ok) throw new Error('provider')
    return response.json()
  }

  async function discover(issuer) {
    if (!discovered.has(issuer)) {
      const doc = await getJson(`${issuer}/.well-known/openid-configuration`)
      if (doc.issuer !== issuer) throw new Error('discovery')
      for (const field of ['authorization_endpoint', 'token_endpoint', 'jwks_uri']) {
        if (new URL(doc[field]).protocol !== 'https:') throw new Error('discovery')
      }
      discovered.set(issuer, doc)
    }
    return discovered.get(issuer)
  }

  function keep(map, key, value, ms) {
    const now = Date.now()
    for (const [id, item] of map) if (item.exp <= now) map.delete(id)
    if (map.size >= MAX_PENDING) throw new Error('busy')
    map.set(key, { ...value, exp: now + ms })
  }

  function take(map, key) {
    const item = map.get(key)
    map.delete(key)
    return item && item.exp > Date.now() ? item : null
  }

  return {
    origin,
    providers() {
      return Object.fromEntries(Object.keys(PROVIDERS).map((name) => [name, Boolean(config(name))]))
    },
    async start(name) {
      const client = config(name)
      if (!client) throw new Error('off')
      const doc = await discover(client.issuer)
      const state = random()
      const binding = random()
      const nonce = random()
      const verifier = random()
      keep(flows, state, { name, binding, nonce, verifier }, FLOW_MS)
      const url = new URL(doc.authorization_endpoint)
      url.search = new URLSearchParams({
        response_type: 'code',
        client_id: client.clientId,
        redirect_uri: client.redirectUri,
        scope: client.scope,
        state,
        nonce,
        code_challenge: createHash('sha256').update(verifier).digest('base64url'),
        code_challenge_method: 'S256',
      }).toString()
      return { url: url.href, binding }
    },
    async callback(name, params, binding) {
      const flow = take(flows, params.get('state') ?? '')
      const code = params.get('code')
      const client = config(name)
      if (!flow || !client || flow.name !== name || !sameSecret(flow.binding, binding) || !code) throw new Error('flow')
      const doc = await discover(client.issuer)
      const body = new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: client.redirectUri, code_verifier: flow.verifier })
      const headers = { accept: 'application/json', 'content-type': 'application/x-www-form-urlencoded' }
      if (client.secret && client.auth === 'basic') {
        headers.authorization = `Basic ${Buffer.from(`${formEncode(client.clientId)}:${formEncode(client.secret)}`).toString('base64')}`
      } else {
        body.set('client_id', client.clientId)
        if (client.secret) body.set('client_secret', client.secret)
      }
      const tokens = await getJson(doc.token_endpoint, { method: 'POST', headers, body: body.toString() })
      const { keys } = await getJson(doc.jwks_uri)
      const claims = verifyIdToken(tokens.id_token, { keys: keys ?? [], issuer: doc.issuer, clientId: client.clientId, nonce: flow.nonce })
      return JSON.stringify([doc.issuer, client.clientId, claims.sub])
    },
    handoff(userId) {
      const ticket = random()
      keep(handoffs, ticket, { userId }, HANDOFF_MS)
      return ticket
    },
    finish(ticket) {
      return take(handoffs, ticket)?.userId ?? null
    },
  }
}
