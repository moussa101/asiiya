export const CURRENCIES = ['EUR', 'EGP']
const SOURCE = 'https://open.er-api.com/v6/latest/EUR'
const FRESH_MS = 6 * 60 * 60 * 1000
const STALE_MS = 3 * 24 * 60 * 60 * 1000

// Returns how many EGP one EUR buys, or null when no recent rate is known.
export function createRates(fetchImpl = (...args) => fetch(...args), now = Date.now) {
  let known = null
  let tried = -Infinity
  let pending = null
  async function load() {
    tried = now()
    try {
      const response = await fetchImpl(SOURCE, { signal: AbortSignal.timeout(5000) })
      const egp = Number((await response.json())?.rates?.EGP)
      if (response.ok && Number.isFinite(egp) && egp > 0) known = { egp, at: now() }
    } catch {
      // The last known rate covers short outages.
    }
  }
  return async function egpPerEur() {
    const age = known ? now() - known.at : Infinity
    if (age > FRESH_MS && now() - tried > 60_000) pending ??= load().finally(() => { pending = null })
    if (pending) await pending
    return known && now() - known.at < STALE_MS ? known.egp : null
  }
}

export function convert(amount, from, to, egpPerEur) {
  if (from === to) return amount
  return Math.round(to === 'EGP' ? amount * egpPerEur : amount / egpPerEur)
}
