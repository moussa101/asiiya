import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { scrubbedEnv } from './env.mjs'
import { deskPython } from './pypalm-root.mjs'

const ART_LIMIT = 2_000_000

const PLAYLIST = /playlist[/:]([A-Za-z0-9]+)/

export function playlistId(url) {
  const match = String(url ?? '').match(PLAYLIST)
  return match ? match[1] : null
}

export function allowedArtUrl(value) {
  try {
    const url = new URL(String(value ?? ''))
    if (url.protocol !== 'https:') return null
    const host = url.hostname.toLowerCase()
    if (host === 'i.scdn.co' || host === 'mosaic.scdn.co' || host.endsWith('.scdn.co') || host.endsWith('.spotifycdn.com')) {
      return url
    }
    return null
  } catch {
    return null
  }
}

async function fetchArt(fetchImpl, start) {
  let current = allowedArtUrl(start)
  if (!current) return null
  for (let hop = 0; hop < 4; hop += 1) {
    const response = await fetchImpl(current.href, {
      redirect: 'manual',
      signal: AbortSignal.timeout(10_000),
    })
    if (response.status >= 300 && response.status < 400) {
      const next = response.headers.get('location')
      if (!next) return null
      current = allowedArtUrl(new URL(next, current).href)
      if (!current) return null
      continue
    }
    return response
  }
  return null
}

async function artBytes(response) {
  const declared = Number(response.headers.get('content-length'))
  if (Number.isFinite(declared) && declared > ART_LIMIT) return null
  const bytes = Buffer.from(await response.arrayBuffer())
  if (bytes.length === 0 || bytes.length > ART_LIMIT) return null
  return bytes
}

function pythonBin() {
  return deskPython() || join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'pypalm', '.venv', 'bin', 'python')
}

function imageTheory(bytes) {
  const dir = mkdtempSync(join(tmpdir(), 'asiiya-art-'))
  const file = join(dir, 'art')
  writeFileSync(file, bytes)
  const script = `
import json, sys
from pathlib import Path
import numpy as np
from PIL import Image
Image.MAX_IMAGE_PIXELS = 4_000_000
opened = Image.open(sys.argv[1])
if opened.width * opened.height > 4_000_000:
    raise SystemExit(1)
image = np.asarray(opened.convert("RGB"), dtype=np.uint8)
flat = np.ascontiguousarray(image).reshape(-1)
restored = np.packbits(np.unpackbits(flat))
mae = float(np.mean(np.abs(flat.astype(np.int16) - restored.astype(np.int16))))
gray = image.mean(axis=2).astype(np.float64) / 255.0
patch = 8
height, width = gray.shape
height -= height % patch
width -= width % patch
gray = gray[:height, :width]
rows = [gray[y:y+patch, x:x+patch].reshape(-1) for y in range(0, height, patch) for x in range(0, width, patch)]
matrix = np.stack(rows)
mean = matrix.mean(axis=0)
centered = matrix - mean
_, singular, vt = np.linalg.svd(centered, full_matrices=False)
rank = min(8, vt.shape[0])
recon = (centered @ vt[:rank].T) @ vt[:rank]
mse = float(np.mean((centered - recon) ** 2))
rng = np.random.default_rng(0)
basis = rng.normal(size=(centered.shape[1], rank))
q, _ = np.linalg.qr(basis)
random_recon = (centered @ q[:, :rank]) @ q[:, :rank].T
random_mse = float(np.mean((centered - random_recon) ** 2))
total = float((singular ** 2).sum())
energy = float((singular[:rank] ** 2).sum() / max(total, 1e-12))
print(json.dumps({"mae": mae, "exact": bool(np.array_equal(flat, restored)), "eigenMse": round(mse, 6), "randomMse": round(random_mse, 6), "energy": round(energy, 4)}))
`
  const result = spawnSync(pythonBin(), ['-c', script, file], { encoding: 'utf8', env: scrubbedEnv(), timeout: 15_000 })
  rmSync(dir, { recursive: true, force: true })
  if (result.status !== 0) return null
  const line = result.stdout.trim().split('\n').pop()
  return JSON.parse(line)
}

export async function spotifyTheory(url, fetchImpl = fetch) {
  const id = playlistId(url)
  if (!id) return { ok: false, error: 'That is not a Spotify playlist.' }
  const page = `https://open.spotify.com/playlist/${id}`
  let meta
  try {
    meta = await fetchImpl(`https://open.spotify.com/oembed?url=${encodeURIComponent(page)}`, {
      redirect: 'error',
      signal: AbortSignal.timeout(10_000),
    })
  } catch {
    return { ok: false, error: 'Spotify did not return that playlist.' }
  }
  if (!meta.ok) return { ok: false, error: 'Spotify did not return that playlist.' }
  const body = await meta.json()
  let art
  try {
    art = await fetchArt(fetchImpl, body.thumbnail_url)
  } catch {
    return { ok: false, error: 'Spotify art could not be read.' }
  }
  if (!art?.ok) return { ok: false, error: 'Spotify art could not be read.' }
  const bytes = await artBytes(art)
  if (!bytes) return { ok: false, error: 'Spotify art could not be read.' }
  const theory = imageTheory(bytes)
  if (!theory) return { ok: false, error: 'The theory check could not finish.' }
  const holds = theory.exact && theory.mae === 0 && theory.eigenMse < theory.randomMse
  return {
    ok: true,
    title: String(body.title ?? 'Spotify'),
    holds,
    mae: theory.mae,
    exact: theory.exact,
    eigenMse: theory.eigenMse,
    randomMse: theory.randomMse,
    energy: theory.energy,
  }
}
