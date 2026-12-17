import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadPepper } from './hasher.mjs'
import { readSealed } from './seal.mjs'

const DATA = join(dirname(fileURLToPath(import.meta.url)), '..', 'data')
// data/show.sealed.json is the hidden synopsis. It is not read here.

export async function askHer(text) {
  const said = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 280)
  if (!said) return { ok: false, error: 'Say something.' }
  const key = process.env.XAI_API_KEY || process.env.GROK_API_KEY || ''
  if (!key) return { ok: false, error: 'Grok is not connected.' }
  let voice
  try {
    voice = readSealed(join(DATA, 'her-voice.sealed.json'), loadPepper(DATA))
  } catch {
    return { ok: false, error: 'Her voice is sealed and could not be opened.' }
  }
  const response = await fetch('https://api.x.ai/v1/chat/completions', {
    method: 'POST',
    headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      model: process.env.GROK_MODEL || 'grok-3-mini',
      max_tokens: 60,
      temperature: 0.3,
      messages: [
        { role: 'system', content: voice },
        { role: 'user', content: said },
      ],
    }),
  })
  if (!response.ok) return { ok: false, error: 'Grok did not answer.' }
  const body = await response.json()
  const reply = body?.choices?.[0]?.message?.content
  if (!reply) return { ok: false, error: 'Grok did not answer.' }
  return { ok: true, reply: String(reply).trim().slice(0, 400) }
}
