/**
 * Hide a payload the way pypalm hides a privileged message:
 * HMAC-SHA256 over the body (see pypalm.security.mac), with AES-256-GCM
 * so the body itself is not readable. The MAC is checked in constant time.
 */
import { createCipheriv, createDecipheriv, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { readFileSync } from 'node:fs'

function keyFrom(secret) {
  return createHmac('sha256', secret).update('asiiya-seal').digest()
}

export function seal(plain, secret) {
  if (!secret) throw new Error('secret')
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', keyFrom(secret), iv)
  const enc = Buffer.concat([cipher.update(String(plain), 'utf8'), cipher.final()])
  const body = Buffer.concat([iv, cipher.getAuthTag(), enc])
  const mac = createHmac('sha256', secret).update(body).digest('hex')
  return { v: 1, mac, body: body.toString('base64') }
}

export function openSealed(packed, secret) {
  if (!secret || !packed?.body || !packed?.mac) throw new Error('mac')
  const body = Buffer.from(packed.body, 'base64')
  const mac = createHmac('sha256', secret).update(body).digest()
  const given = Buffer.from(String(packed.mac).trim().toLowerCase(), 'hex')
  if (given.length !== mac.length || !timingSafeEqual(given, mac)) throw new Error('mac')
  const decipher = createDecipheriv('aes-256-gcm', keyFrom(secret), body.subarray(0, 12))
  decipher.setAuthTag(body.subarray(12, 28))
  return Buffer.concat([decipher.update(body.subarray(28)), decipher.final()]).toString('utf8')
}

export function readSealed(path, secret) {
  return openSealed(JSON.parse(readFileSync(path, 'utf8')), secret)
}
