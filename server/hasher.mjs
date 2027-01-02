import { spawnSync } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { randomBytes } from 'node:crypto'
import { scrubbedEnv } from './env.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const SOURCE = join(ROOT, 'hasher', 'hasher.c')
const BINARY = join(ROOT, 'hasher', 'asiiya-hash')

export function hasherBinary() {
  const stale = !existsSync(BINARY) || statSync(SOURCE).mtimeMs > statSync(BINARY).mtimeMs
  if (stale) {
    mkdirSync(dirname(BINARY), { recursive: true })
    const built = spawnSync('clang', ['-O2', '-o', BINARY, SOURCE], { encoding: 'utf8', env: scrubbedEnv() })
    if (built.status !== 0) {
      throw new Error('The password hasher could not be built.')
    }
  }
  return BINARY
}

function run(args, input) {
  const result = spawnSync(hasherBinary(), args, { input, encoding: 'utf8', env: scrubbedEnv() })
  return result
}

export function hashPassword(password) {
  const result = run(['hash'], String(password))
  if (result.status !== 0) throw new Error('The password could not be hashed.')
  return result.stdout.trim()
}

export function verifyPassword(password, stored) {
  if (!stored || !String(stored).startsWith('pbkdf2-sha256:')) return false
  const result = run(['verify', String(stored).trim()], String(password))
  return result.status === 0
}

export function emailMac(pepper, email) {
  const result = run(['mac'], `${pepper} ${String(email).trim().toLowerCase()}`)
  if (result.status !== 0) throw new Error('The account could not be recorded.')
  return result.stdout.trim()
}

export function loadPepper(dir) {
  mkdirSync(dir, { recursive: true })
  const path = join(dir, 'pepper')
  if (!existsSync(path)) writeFileSync(path, randomBytes(32).toString('hex'), { mode: 0o600 })
  chmodSync(path, 0o600)
  return readFileSync(path, 'utf8').trim()
}
