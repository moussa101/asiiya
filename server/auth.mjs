import { timingSafeEqual } from 'node:crypto'
import { readFileSync } from 'node:fs'

/**
 * Compare two strings without leaking which character differed.
 * A length mismatch still returns false, and still walks a dummy buffer
 * so the missing-password case is not a fast path.
 */
export function sameSecret(left, right) {
  const a = Buffer.from(String(left ?? ''))
  const b = Buffer.from(String(right ?? ''))
  const width = Math.max(a.length, b.length, 1)
  const aa = Buffer.alloc(width)
  const bb = Buffer.alloc(width)
  a.copy(aa)
  b.copy(bb)
  return a.length === b.length && a.length > 0 && timingSafeEqual(aa, bb)
}

export function loadEnv(text) {
  const out = {}
  for (const line of String(text).split('\n')) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const eq = trimmed.indexOf('=')
    if (eq < 1) continue
    const key = trimmed.slice(0, eq).trim()
    let value = trimmed.slice(eq + 1).trim()
    if ((value.startsWith("'") && value.endsWith("'")) || (value.startsWith('"') && value.endsWith('"'))) {
      value = value.slice(1, -1)
    }
    out[key] = value
  }
  return out
}

export function readEnvFile(path) {
  try {
    return loadEnv(readFileSync(path, 'utf8'))
  } catch {
    return {}
  }
}

export function checkLogin(input, expected) {
  const email = String(input?.email ?? '').trim().toLowerCase()
  const password = String(input?.password ?? '')
  const wantEmail = String(expected?.email ?? '').trim().toLowerCase()
  const wantPassword = String(expected?.password ?? '')
  if (!wantEmail || !wantPassword) return false
  return sameSecret(email, wantEmail) && sameSecret(password, wantPassword)
}
