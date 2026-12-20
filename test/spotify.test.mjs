import { test } from 'node:test'
import assert from 'node:assert/strict'
import { allowedArtUrl, playlistId, spotifyTheory } from '../server/spotify.mjs'

test('playlist ids stay on Spotify, and art stays on Spotify hosts', () => {
  assert.equal(playlistId('https://open.spotify.com/playlist/abc123'), 'abc123')
  assert.equal(allowedArtUrl('https://i.scdn.co/image/abc')?.hostname, 'i.scdn.co')
  assert.equal(allowedArtUrl('https://image-cdn-ak.spotifycdn.com/image/abc')?.hostname, 'image-cdn-ak.spotifycdn.com')
  assert.equal(allowedArtUrl('http://i.scdn.co/image/abc'), null)
  assert.equal(allowedArtUrl('https://127.0.0.1/secret'), null)
  assert.equal(allowedArtUrl('https://example.com/image'), null)
})

test('a thumbnail outside Spotify is not fetched', async () => {
  const calls = []
  const result = await spotifyTheory('https://open.spotify.com/playlist/abc123', async (url) => {
    calls.push(String(url))
    return {
      ok: true,
      status: 200,
      headers: { get: () => null },
      json: async () => ({ title: 'Night', thumbnail_url: 'https://127.0.0.1/secret' }),
    }
  })
  assert.equal(result.ok, false)
  assert.equal(calls.length, 1)
  assert.equal(calls[0].startsWith('https://open.spotify.com/oembed?'), true)
})
