import { imageTheory } from './theory.mjs'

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
