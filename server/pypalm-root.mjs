import { existsSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))

function usable(root) {
  if (!root) return false
  const base = resolve(root)
  return existsSync(join(base, 'src', 'pypalm', 'parser', 'analyze.py'))
    && existsSync(join(base, 'src', 'pypalm', 'visual', 'color.py'))
    && existsSync(join(base, 'src', 'pypalm', 'detectors', 'pipeline.py'))
}

export function deskPypalmRoot() {
  const candidates = [
    process.env.PYPALM_ROOT,
    join(HERE, '..', '..', 'pypalm-desk'),
    join(HERE, '..', '..', 'pypalm'),
  ]
  for (const candidate of candidates) {
    if (usable(candidate)) return resolve(candidate)
  }
  return null
}

export function deskPython() {
  const root = deskPypalmRoot()
  if (!root) return null
  const venv = join(root, '.venv', 'bin', 'python')
  return existsSync(venv) ? venv : null
}
