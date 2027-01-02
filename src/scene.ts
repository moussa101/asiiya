/** Default trip. An empty label shows the stop's own name. */

export type Card = { id: 'home' | 'outbound' | 'stay' | 'return'; label: string }

export const DEFAULT_CARDS: Card[] = [
  { id: 'home', label: '' },
  { id: 'outbound', label: '' },
  { id: 'stay', label: '' },
  { id: 'return', label: '' },
]

// Older boards saved the English stop names as labels.
const OLD_LABELS = { home: 'Home', outbound: 'Outbound', stay: 'Stay', return: 'Return' }

export function loadCards(saved: Card[] | null): Card[] {
  return DEFAULT_CARDS.map(({ id }) => {
    const label = saved?.find((card) => card.id === id)?.label ?? ''
    return { id, label: label === OLD_LABELS[id] ? '' : label }
  })
}

export type Currency = 'EUR' | 'EGP'

export const BANDS: Record<Currency, number[]> = {
  EUR: [500, 1000, 2000, 4000, 8000],
  EGP: [25000, 50000, 100000, 200000, 400000],
}
